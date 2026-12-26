use crate::{
    auth::password::hash_password,
    config::{AppConfig, VpnMode},
};
use anyhow::{Context, Result};
use chrono::Utc;
use sqlx::{
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions},
    SqlitePool,
};
use std::str::FromStr;
use uuid::Uuid;

struct Migration {
    version: i64,
    name: &'static str,
    sql: &'static str,
}

const MIGRATIONS: &[Migration] = &[
    Migration {
        version: 1,
        name: "0001_initial_schema",
        sql: include_str!("../migrations/0001_initial_schema.sql"),
    },
    Migration {
        version: 2,
        name: "0002_vpn_credentials_secret_ref",
        sql: include_str!("../migrations/0002_vpn_credentials_secret_ref.sql"),
    },
];

pub async fn init_pool(database_url: &str) -> Result<SqlitePool> {
    let options = SqliteConnectOptions::from_str(database_url)
        .with_context(|| format!("invalid DATABASE_URL: {database_url}"))?
        .create_if_missing(true)
        .journal_mode(SqliteJournalMode::Wal)
        .foreign_keys(true);

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(options)
        .await
        .with_context(|| format!("failed to connect to SQLite at {database_url}"))?;

    restrict_db_permissions(database_url);

    Ok(pool)
}

fn restrict_db_permissions(database_url: &str) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let path_part = database_url
            .strip_prefix("sqlite://")
            .unwrap_or(database_url)
            .split('?')
            .next()
            .unwrap_or("");
        if path_part.is_empty() || path_part == ":memory:" {
            return;
        }
        for candidate in [
            path_part.to_string(),
            format!("{path_part}-wal"),
            format!("{path_part}-shm"),
        ] {
            let p = std::path::Path::new(&candidate);
            if p.exists() {
                if let Err(err) = std::fs::set_permissions(p, std::fs::Permissions::from_mode(0o600))
                {
                    tracing::warn!(path = %candidate, error = ?err, "failed to set 0600 permissions on SQLite file");
                }
            }
        }
    }
    #[cfg(not(unix))]
    {
        let _ = database_url;
    }
}

pub async fn migrate_and_seed(pool: &SqlitePool, config: &AppConfig) -> Result<()> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL
        )
        "#,
    )
    .execute(pool)
    .await
    .context("failed to create schema_migrations table")?;

    for migration in MIGRATIONS {
        let applied = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(1) FROM schema_migrations WHERE version = ?1",
        )
        .bind(migration.version)
        .fetch_one(pool)
        .await
        .with_context(|| format!("failed to check migration {}", migration.name))?;

        if applied > 0 {
            continue;
        }

        let mut tx = pool
            .begin()
            .await
            .with_context(|| format!("failed to start transaction for {}", migration.name))?;

        sqlx::raw_sql(migration.sql)
            .execute(&mut *tx)
            .await
            .with_context(|| format!("failed to apply migration {}", migration.name))?;

        let now = Utc::now().to_rfc3339();
        sqlx::query(
            "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?1, ?2, ?3)",
        )
        .bind(migration.version)
        .bind(migration.name)
        .bind(&now)
        .execute(&mut *tx)
        .await
        .with_context(|| format!("failed to record migration {}", migration.name))?;

        tx.commit()
            .await
            .with_context(|| format!("failed to commit migration {}", migration.name))?;

        tracing::info!(
            version = migration.version,
            name = migration.name,
            "applied SQLite migration"
        );
    }

    // Seed initial admin if absent
    let email = config.admin_email.trim().to_lowercase();
    let existing = sqlx::query_scalar::<_, i64>("SELECT COUNT(1) FROM admins WHERE email = ?1")
        .bind(&email)
        .fetch_one(pool)
        .await
        .context("failed to check existing admin")?;

    if existing == 0 {
        let id = Uuid::new_v4().to_string();
        let password_hash = hash_password(&config.admin_password)?;
        let now = Utc::now().to_rfc3339();

        sqlx::query(
            r#"
            INSERT INTO admins (id, email, name, role, password_hash, is_active, created_at)
            VALUES (?1, ?2, ?3, 'owner', ?4, 1, ?5)
            "#,
        )
        .bind(&id)
        .bind(&email)
        .bind(config.admin_name.trim())
        .bind(&password_hash)
        .bind(&now)
        .execute(pool)
        .await
        .context("failed to seed initial admin account")?;

        tracing::info!(email = %email, "seeded initial admin account into SQLite");
    }

    // Seed one mock gateway in MOCK mode so local dev has a realistic server row
    if config.vpn_mode == VpnMode::Mock {
        let server_count = sqlx::query_scalar::<_, i64>("SELECT COUNT(1) FROM vpn_servers")
            .fetch_one(pool)
            .await
            .context("failed to count vpn_servers")?;

        if server_count == 0 {
            let now = Utc::now().to_rfc3339();
            let server_id = Uuid::new_v4().to_string();

            sqlx::query(
                r#"
                INSERT INTO vpn_servers (
                    id, name, region, hostname, public_ip, listen_port,
                    protocol, subnet_cidr, status, max_peers, created_at, updated_at
                )
                VALUES (?1, 'mock-wg-01', 'local-mock', 'mock-wg-01.tunnelgate.local', '127.0.0.1', ?2, 'wireguard', ?3, 'online', 250, ?4, ?4)
                "#,
            )
            .bind(&server_id)
            .bind(i64::from(config.wireguard_port))
            .bind(&config.wireguard_subnet)
            .bind(&now)
            .execute(pool)
            .await
            .context("failed to seed mock vpn_server")?;

            tracing::info!(server = "mock-wg-01", "seeded MOCK vpn_server row");
        }
    }

    Ok(())
}

pub async fn record_audit_log(
    pool: &SqlitePool,
    admin_id: Option<&str>,
    action: &str,
    entity_type: &str,
    entity_id: Option<&str>,
    details_json: Option<&str>,
) {
    let now = Utc::now().to_rfc3339();
    if let Err(err) = sqlx::query(
        r#"
        INSERT INTO audit_logs (admin_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6)
        "#,
    )
    .bind(admin_id)
    .bind(action)
    .bind(entity_type)
    .bind(entity_id)
    .bind(details_json)
    .bind(&now)
    .execute(pool)
    .await
    {
        tracing::warn!(error = ?err, action, "failed to write audit log");
    }
}
