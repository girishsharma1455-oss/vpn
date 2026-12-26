use crate::auth::model::{AdminRow, Claims};
use crate::config::AppConfig;
use anyhow::{Context, Result};
use chrono::{DateTime, Duration, Utc};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use uuid::Uuid;

pub struct IssuedToken {
    pub token: String,
    pub token_id: String,
    pub expires_at: DateTime<Utc>,
}

pub fn issue_token(config: &AppConfig, admin: &AdminRow) -> Result<IssuedToken> {
    let now = Utc::now();
    let expires_at = now + Duration::hours(config.jwt_ttl_hours);
    let token_id = Uuid::new_v4().to_string();

    let claims = Claims {
        sub: admin.id.clone(),
        jti: token_id.clone(),
        email: admin.email.clone(),
        role: admin.role.clone(),
        iat: now.timestamp() as usize,
        exp: expires_at.timestamp() as usize,
    };

    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(config.jwt_secret.as_bytes()),
    )
    .context("failed to sign JWT")?;

    Ok(IssuedToken {
        token,
        token_id,
        expires_at,
    })
}

pub fn verify_token(config: &AppConfig, token: &str) -> Result<Claims> {
    let data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(config.jwt_secret.as_bytes()),
        &Validation::default(),
    )
    .context("invalid or expired session token")?;

    Ok(data.claims)
}
