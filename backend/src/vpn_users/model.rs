use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct VpnUserSummary {
    pub id: String,
    pub username: String,
    pub email: Option<String>,
    pub full_name: Option<String>,
    pub status: String,
    pub bandwidth_limit_mb: Option<i64>,
    pub max_devices: i64,
    pub notes: Option<String>,
    pub expires_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub peer_count: i64,
    pub has_credentials: bool,
}

#[derive(Debug, Deserialize)]
pub struct CreateVpnUserRequest {
    pub username: String,
    pub password: String,
    pub email: Option<String>,
    pub full_name: Option<String>,
    pub max_devices: Option<i64>,
    pub bandwidth_limit_mb: Option<i64>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateVpnUserStatusRequest {
    pub status: String,
}

#[derive(Debug, Serialize)]
pub struct VpnUserListResponse {
    pub users: Vec<VpnUserSummary>,
}

#[derive(Debug, Serialize)]
pub struct VpnUserResponse {
    pub user: VpnUserSummary,
}
