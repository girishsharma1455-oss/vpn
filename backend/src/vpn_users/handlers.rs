use crate::{
    auth::{handlers::require_admin, password::hash_password},
    db::record_audit_log,
    error::AppError,
    vpn_users::model::{
        CreateVpnUserRequest, UpdateVpnUserStatusRequest, VpnUserListResponse, VpnUserResponse,
        VpnUserSummary,
    },
    AppState,
};
use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use axum_extra::extract::cookie::CookieJar;
use chrono::Utc;
use std::sync::Arc;
use uuid::Uuid;

fn validate_username(raw: &str) -> Result<String, AppError> {
    let username = raw.trim().to_lowercase();
    if username.len() < 3 || username.len() > 32 {
        return Err(AppError::BadRequest(
            "Username must be between 3 and 32 characters.".to_string(),
        ));
    }
    if !username
        .chars()
        .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_' || c == '.')
    {
        return Err(AppError::BadRequest(
            "Username may only contain letters, numbers, dots, hyphens, and underscores."
                .to_string(),
        ));
    }
    Ok(username)
}

fn clean_optional(value: Option<String>) -> Option<String> {
    value
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

pub async fn list_vpn_users(
    State(state): State<Arc<AppState>>,
    jar: CookieJar,
) -> Result<Json<VpnUserListResponse>, AppError> {
    let _admin = require_admin(&state, &jar).await?;

    let users = sqlx::query_as::<_, VpnUserSummary>(
        r#"
        SELECT
            u.id,
            u.username,
            u.email,
            u.full_name,
            u.status,
            u.bandwidth_limit_mb,
            u.max_devices,
            u.notes,
            u.expires_at,
            u.created_at,
            u.updated_at,
            (SELECT COUNT(1) FROM vpn_peers p WHERE p.vpn_user_id = u.id) AS peer_count,
            EXISTS(
                SELECT 1 FROM vpn_credentials c
                WHERE c.vpn_user_id = u.id AND c.is_active = 1
            ) AS has_credentials
        FROM vpn_users u
        ORDER BY u.created_at DESC
        "#,
    )
    .fetch_all(&state.pool)
    .await?;

    Ok(Json(VpnUserListResponse { users }))
}

pub async fn create_vpn_user(
    State(state): State<Arc<AppState>>,
    jar: CookieJar,
    Json(payload): Json<CreateVpnUserRequest>,
) -> Result<(StatusCode, Json<VpnUserResponse>), AppError> {
    let admin = require_admin(&state, &jar).await?;
    if state.config.vpn_read_only_mode || !state.config.vpn_allow_user_create {
        return Err(AppError::Forbidden(
            "Creating VPN users is disabled by server configuration.".to_string(),
        ));
    }

    let username = validate_username(&payload.username)?;
    if payload.password.len() < 8 {
        return Err(AppError::BadRequest(
            "VPN password must be at least 8 characters.".to_string(),
        ));
    }

    let max_devices = payload.max_devices.unwrap_or(3);
    if !(1..=50).contains(&max_devices) {
        return Err(AppError::BadRequest(
            "Max devices must be between 1 and 50.".to_string(),
        ));
    }

    if let Some(limit) = payload.bandwidth_limit_mb {
        if limit <= 0 {
            return Err(AppError::BadRequest(
                "Bandwidth limit must be a positive number.".to_string(),
            ));
        }
    }

    let email = clean_optional(payload.email).map(|s| s.to_lowercase());
    let full_name = clean_optional(payload.full_name);
    let notes = clean_optional(payload.notes);

    let secret_hash = hash_password(&payload.password)?;
    let user_id = Uuid::new_v4().to_string();
    let cred_id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    let mut tx = state.pool.begin().await?;

    let insert_user = sqlx::query(
        r#"
        INSERT INTO vpn_users (
            id, username, email, full_name, status,
            bandwidth_limit_mb, max_devices, notes,
            created_by_admin_id, created_at, updated_at
        )
        VALUES (?1, ?2, ?3, ?4, 'active', ?5, ?6, ?7, ?8, ?9, ?9)
        "#,
    )
    .bind(&user_id)
    .bind(&username)
    .bind(&email)
    .bind(&full_name)
    .bind(payload.bandwidth_limit_mb)
    .bind(max_devices)
    .bind(&notes)
    .bind(&admin.id)
    .bind(&now)
    .execute(&mut *tx)
    .await;

    if let Err(err) = insert_user {
        let msg = err.to_string();
        if msg.contains("UNIQUE constraint failed: vpn_users.username") {
            return Err(AppError::Conflict(format!(
                "Username '{username}' is already in use."
            )));
        }
        if msg.contains("UNIQUE constraint failed: vpn_users.email") {
            return Err(AppError::Conflict(
                "That email address is already assigned to another VPN user.".to_string(),
            ));
        }
        return Err(AppError::Database(err));
    }

    sqlx::query(
        r#"
        INSERT INTO vpn_credentials (
            id, vpn_user_id, auth_type, secret_hash, is_active, created_at
        )
        VALUES (?1, ?2, 'password', ?3, 1, ?4)
        "#,
    )
    .bind(&cred_id)
    .bind(&user_id)
    .bind(&secret_hash)
    .bind(&now)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    let details = serde_json::json!({
        "username": username,
        "max_devices": max_devices,
        "bandwidth_limit_mb": payload.bandwidth_limit_mb,
    })
    .to_string();

    record_audit_log(
        &state.pool,
        Some(&admin.id),
        "vpn_user.created",
        "vpn_user",
        Some(&user_id),
        Some(&details),
    )
    .await;

    let user = VpnUserSummary {
        id: user_id,
        username,
        email,
        full_name,
        status: "active".to_string(),
        bandwidth_limit_mb: payload.bandwidth_limit_mb,
        max_devices,
        notes,
        expires_at: None,
        created_at: now.clone(),
        updated_at: now,
        peer_count: 0,
        has_credentials: true,
    };

    Ok((StatusCode::CREATED, Json(VpnUserResponse { user })))
}

pub async fn update_vpn_user_status(
    State(state): State<Arc<AppState>>,
    jar: CookieJar,
    Path(id): Path<String>,
    Json(payload): Json<UpdateVpnUserStatusRequest>,
) -> Result<Json<VpnUserResponse>, AppError> {
    let admin = require_admin(&state, &jar).await?;
    if state.config.vpn_read_only_mode {
        return Err(AppError::Forbidden(
            "VPN changes are disabled while read-only mode is active.".to_string(),
        ));
    }

    let status = payload.status.trim().to_lowercase();
    if !matches!(status.as_str(), "active" | "suspended" | "revoked") {
        return Err(AppError::BadRequest(
            "Status must be active, suspended, or revoked.".to_string(),
        ));
    }

    let now = Utc::now().to_rfc3339();
    let result = sqlx::query("UPDATE vpn_users SET status = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&status)
        .bind(&now)
        .bind(&id)
        .execute(&state.pool)
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("VPN user not found.".to_string()));
    }

    let details = serde_json::json!({ "status": status }).to_string();
    record_audit_log(
        &state.pool,
        Some(&admin.id),
        "vpn_user.status_updated",
        "vpn_user",
        Some(&id),
        Some(&details),
    )
    .await;

    let user = sqlx::query_as::<_, VpnUserSummary>(
        r#"
        SELECT
            u.id, u.username, u.email, u.full_name, u.status,
            u.bandwidth_limit_mb, u.max_devices, u.notes, u.expires_at,
            u.created_at, u.updated_at,
            (SELECT COUNT(1) FROM vpn_peers p WHERE p.vpn_user_id = u.id) AS peer_count,
            EXISTS(
                SELECT 1 FROM vpn_credentials c
                WHERE c.vpn_user_id = u.id AND c.is_active = 1
            ) AS has_credentials
        FROM vpn_users u
        WHERE u.id = ?1
        "#,
    )
    .bind(&id)
    .fetch_one(&state.pool)
    .await?;

    Ok(Json(VpnUserResponse { user }))
}

pub async fn delete_vpn_user(
    State(state): State<Arc<AppState>>,
    jar: CookieJar,
    Path(id): Path<String>,
) -> Result<StatusCode, AppError> {
    let admin = require_admin(&state, &jar).await?;
    if state.config.vpn_read_only_mode || !state.config.vpn_allow_user_delete {
        return Err(AppError::Forbidden(
            "Deleting VPN users is disabled by server configuration.".to_string(),
        ));
    }

    let result = sqlx::query("DELETE FROM vpn_users WHERE id = ?1")
        .bind(&id)
        .execute(&state.pool)
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("VPN user not found.".to_string()));
    }

    record_audit_log(
        &state.pool,
        Some(&admin.id),
        "vpn_user.deleted",
        "vpn_user",
        Some(&id),
        None,
    )
    .await;

    Ok(StatusCode::NO_CONTENT)
}
