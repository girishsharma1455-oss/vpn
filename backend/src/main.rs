mod auth;
mod config;
mod db;
mod error;
mod vpn_users;

use anyhow::Context;
use auth::handlers as auth_handlers;
use axum::{
    extract::State,
    http::{header, HeaderValue, Method, StatusCode},
    routing::{delete, get, patch, post},
    Json, Router,
};
use axum_extra::extract::cookie::CookieJar;
use config::AppConfig;
use error::AppError;
use serde::Serialize;
use sqlx::SqlitePool;
use std::sync::Arc;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};
use vpn_users::handlers as vpn_user_handlers;

#[derive(Clone)]
pub struct AppState {
    pub pool: SqlitePool,
    pub config: AppConfig,
}

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    service: &'static str,
    database: &'static str,
    vpn_mode: &'static str,
    version: &'static str,
}

#[derive(Serialize)]
struct WireGuardPublicConfig {
    interface: String,
    port: u16,
    subnet: String,
    config_path: String,
}

#[derive(Serialize)]
struct StrongSwanPublicConfig {
    connection: String,
    subnet: String,
    config_path: String,
    secrets_path: String,
}

#[derive(Serialize)]
struct ServerPublicConfig {
    id: String,
    name: String,
    ssh_configured: bool,
    ssh_port: u16,
    strict_host_key_checking: bool,
}

#[derive(Serialize)]
struct PermissionsPublicConfig {
    read_only_mode: bool,
    allow_user_create: bool,
    allow_user_delete: bool,
    allow_peer_revoke: bool,
    allow_service_restart: bool,
}

#[derive(Serialize)]
struct MonitoringPublicConfig {
    enabled: bool,
    interval_ms: u64,
    health_check_timeout_ms: u64,
    retention_days: u32,
}

#[derive(Serialize)]
struct AuditPublicConfig {
    audit_log_enabled: bool,
    command_log_enabled: bool,
    log_level: String,
    command_timeout_ms: u64,
    max_concurrent_commands: usize,
}

#[derive(Serialize)]
struct PublicConfigResponse {
    app_env: String,
    vpn_mode: &'static str,
    vpn_management_mode: String,
    wireguard: WireGuardPublicConfig,
    strongswan: StrongSwanPublicConfig,
    server: ServerPublicConfig,
    permissions: PermissionsPublicConfig,
    monitoring: MonitoringPublicConfig,
    audit: AuditPublicConfig,
}

async fn health(State(state): State<Arc<AppState>>) -> (StatusCode, Json<HealthResponse>) {
    let db_ok = sqlx::query_scalar::<_, i64>("SELECT 1")
        .fetch_one(&state.pool)
        .await
        .is_ok();

    let status = if db_ok {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };

    (
        status,
        Json(HealthResponse {
            status: if db_ok { "ok" } else { "degraded" },
            service: "tunnelgate-backend",
            database: if db_ok {
                "sqlite:connected"
            } else {
                "sqlite:error"
            },
            vpn_mode: state.config.vpn_mode.as_str(),
            version: env!("CARGO_PKG_VERSION"),
        }),
    )
}

async fn public_config(
    State(state): State<Arc<AppState>>,
    jar: CookieJar,
) -> Result<Json<PublicConfigResponse>, AppError> {
    let _admin = auth_handlers::require_admin(&state, &jar).await?;
    let c = &state.config;

    Ok(Json(PublicConfigResponse {
        app_env: c.app_env.clone(),
        vpn_mode: c.vpn_mode.as_str(),
        vpn_management_mode: c.vpn_management_mode.clone(),
        wireguard: WireGuardPublicConfig {
            interface: c.wireguard_interface.clone(),
            port: c.wireguard_port,
            subnet: c.wireguard_subnet.clone(),
            config_path: c.wireguard_config_path.clone(),
        },
        strongswan: StrongSwanPublicConfig {
            connection: c.strongswan_connection.clone(),
            subnet: c.strongswan_subnet.clone(),
            config_path: c.strongswan_config_path.clone(),
            secrets_path: c.strongswan_secrets_path.clone(),
        },
        server: ServerPublicConfig {
            id: c.vpn_server_id.clone(),
            name: c.vpn_server_name.clone(),
            ssh_configured: c.vpn_server_host.is_some() && c.vpn_ssh_key_path.is_some(),
            ssh_port: c.vpn_ssh_port,
            strict_host_key_checking: c.vpn_ssh_strict_host_key_checking,
        },
        permissions: PermissionsPublicConfig {
            read_only_mode: c.vpn_read_only_mode,
            allow_user_create: c.vpn_allow_user_create,
            allow_user_delete: c.vpn_allow_user_delete,
            allow_peer_revoke: c.vpn_allow_peer_revoke,
            allow_service_restart: c.vpn_allow_service_restart,
        },
        monitoring: MonitoringPublicConfig {
            enabled: c.vpn_monitoring_enabled,
            interval_ms: c.vpn_monitoring_interval_ms,
            health_check_timeout_ms: c.vpn_health_check_timeout_ms,
            retention_days: c.vpn_metrics_retention_days,
        },
        audit: AuditPublicConfig {
            audit_log_enabled: c.vpn_audit_log_enabled,
            command_log_enabled: c.vpn_command_log_enabled,
            log_level: c.vpn_log_level.clone(),
            command_timeout_ms: c.vpn_command_timeout_ms,
            max_concurrent_commands: c.vpn_max_concurrent_commands,
        },
    }))
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let _ = dotenvy::dotenv();

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,tunnelgate_backend=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let config = AppConfig::from_env()?;
    let pool = db::init_pool(&config.database_url).await?;
    db::migrate_and_seed(&pool, &config).await?;

    let allowed_origin = config
        .cors_origin
        .parse::<HeaderValue>()
        .with_context(|| format!("invalid CORS_ORIGIN: {}", config.cors_origin))?;

    let bind_addr = config.bind_addr;
    let state = Arc::new(AppState { pool, config });

    let cors = CorsLayer::new()
        .allow_origin(allowed_origin)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::CONTENT_TYPE, header::ACCEPT, header::AUTHORIZATION])
        .allow_credentials(true);

    let app = Router::new()
        .route("/health", get(health))
        .route("/api/config/public", get(public_config))
        .route("/api/auth/login", post(auth_handlers::login))
        .route("/api/auth/logout", post(auth_handlers::logout))
        .route("/api/auth/me", get(auth_handlers::me))
        .route(
            "/api/vpn-users",
            get(vpn_user_handlers::list_vpn_users).post(vpn_user_handlers::create_vpn_user),
        )
        .route(
            "/api/vpn-users/{id}/status",
            patch(vpn_user_handlers::update_vpn_user_status),
        )
        .route(
            "/api/vpn-users/{id}",
            delete(vpn_user_handlers::delete_vpn_user),
        )
        .with_state(Arc::clone(&state))
        .layer(cors)
        .layer(TraceLayer::new_for_http());

    let listener = tokio::net::TcpListener::bind(bind_addr)
        .await
        .with_context(|| format!("failed to bind to {bind_addr}"))?;

    tracing::info!(
        addr = %bind_addr,
        env = %state.config.app_env,
        vpn_mode = state.config.vpn_mode.as_str(),
        wg_interface = %state.config.wireguard_interface,
        wg_port = state.config.wireguard_port,
        "tunnelgate-backend listening"
    );
    axum::serve(listener, app).await.context("server error")?;

    Ok(())
}
