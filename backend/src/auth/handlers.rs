use crate::{
    auth::{
        model::{AdminPublic, AdminRow, AuthResponse, LoginRequest, LogoutResponse},
        password::verify_password,
        token::{issue_token, verify_token},
        SESSION_COOKIE,
    },
    db::record_audit_log,
    error::AppError,
    AppState,
};
use axum::{extract::State, http::HeaderMap, Json};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use chrono::Utc;
use std::sync::Arc;
use time::Duration;
use uuid::Uuid;

fn build_session_cookie(token: String, ttl_hours: i64, secure: bool) -> Cookie<'static> {
    Cookie::build((SESSION_COOKIE, token))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(secure)
        .max_age(Duration::hours(ttl_hours))
        .build()
}

fn build_clear_cookie(secure: bool) -> Cookie<'static> {
    Cookie::build((SESSION_COOKIE, ""))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(secure)
        .max_age(Duration::seconds(0))
        .build()
}

pub async fn require_admin(state: &AppState, jar: &CookieJar) -> Result<AdminRow, AppError> {
    let token = jar
        .get(SESSION_COOKIE)
        .map(|c| c.value().to_string())
        .ok_or_else(|| AppError::Unauthorized("Authentication required.".to_string()))?;

    let claims = verify_token(&state.config, &token)
        .map_err(|_| AppError::Unauthorized("Session expired. Sign in again.".to_string()))?;

    let now = Utc::now().to_rfc3339();
    let admin = sqlx::query_as::<_, AdminRow>(
        r#"
        SELECT a.id, a.email, a.name, a.role, a.password_hash, a.is_active, a.created_at, a.last_login_at
        FROM admins a
        INNER JOIN admin_sessions s ON s.admin_id = a.id
        WHERE a.id = ?1
          AND a.is_active = 1
          AND s.token_id = ?2
          AND s.revoked_at IS NULL
          AND s.expires_at > ?3
        "#,
    )
    .bind(&claims.sub)
    .bind(&claims.jti)
    .bind(&now)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::Unauthorized("Session is no longer valid.".to_string()))?;

    Ok(admin)
}

pub async fn login(
    State(state): State<Arc<AppState>>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<LoginRequest>,
) -> Result<(CookieJar, Json<AuthResponse>), AppError> {
    let email = payload.email.trim().to_lowercase();
    if email.is_empty() || payload.password.is_empty() {
        return Err(AppError::BadRequest(
            "Email and password are required.".to_string(),
        ));
    }

    let admin = sqlx::query_as::<_, AdminRow>(
        r#"
        SELECT id, email, name, role, password_hash, is_active, created_at, last_login_at
        FROM admins
        WHERE email = ?1
        "#,
    )
    .bind(&email)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::Unauthorized("Invalid email or password.".to_string()))?;

    if admin.is_active == 0 {
        return Err(AppError::Unauthorized(
            "This admin account is disabled.".to_string(),
        ));
    }

    let valid = verify_password(&payload.password, &admin.password_hash)?;
    if !valid {
        return Err(AppError::Unauthorized(
            "Invalid email or password.".to_string(),
        ));
    }

    let now = Utc::now().to_rfc3339();
    let issued = issue_token(&state.config, &admin)?;
    let session_id = Uuid::new_v4().to_string();
    let user_agent = headers
        .get(axum::http::header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .map(ToOwned::to_owned);

    sqlx::query(
        r#"
        INSERT INTO admin_sessions (id, admin_id, token_id, user_agent, expires_at, created_at)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6)
        "#,
    )
    .bind(&session_id)
    .bind(&admin.id)
    .bind(&issued.token_id)
    .bind(user_agent)
    .bind(issued.expires_at.to_rfc3339())
    .bind(&now)
    .execute(&state.pool)
    .await?;

    sqlx::query("UPDATE admins SET last_login_at = ?1 WHERE id = ?2")
        .bind(&now)
        .bind(&admin.id)
        .execute(&state.pool)
        .await?;

    record_audit_log(
        &state.pool,
        Some(&admin.id),
        "admin.login",
        "admin_session",
        Some(&session_id),
        None,
    )
    .await;

    let cookie = build_session_cookie(
        issued.token,
        state.config.jwt_ttl_hours,
        state.config.cookie_secure,
    );

    let mut public_admin: AdminPublic = admin.into();
    public_admin.last_login_at = Some(now);

    Ok((jar.add(cookie), Json(AuthResponse { admin: public_admin })))
}

pub async fn logout(
    State(state): State<Arc<AppState>>,
    jar: CookieJar,
) -> (CookieJar, Json<LogoutResponse>) {
    if let Some(cookie) = jar.get(SESSION_COOKIE) {
        if let Ok(claims) = verify_token(&state.config, cookie.value()) {
            let now = Utc::now().to_rfc3339();
            let _ = sqlx::query(
                "UPDATE admin_sessions SET revoked_at = ?1 WHERE token_id = ?2 AND revoked_at IS NULL",
            )
            .bind(&now)
            .bind(&claims.jti)
            .execute(&state.pool)
            .await;

            record_audit_log(
                &state.pool,
                Some(&claims.sub),
                "admin.logout",
                "admin_session",
                Some(&claims.jti),
                None,
            )
            .await;
        }
    }

    let clear = build_clear_cookie(state.config.cookie_secure);
    (jar.add(clear), Json(LogoutResponse { ok: true }))
}

pub async fn me(
    State(state): State<Arc<AppState>>,
    jar: CookieJar,
) -> Result<Json<AuthResponse>, AppError> {
    let admin = require_admin(&state, &jar).await?;
    Ok(Json(AuthResponse {
        admin: admin.into(),
    }))
}
