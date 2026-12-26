use anyhow::{bail, Context, Result};
use std::net::SocketAddr;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum VpnMode {
    Mock,
    Live,
}

impl VpnMode {
    fn from_env_value(raw: &str) -> Result<Self> {
        match raw.trim().to_ascii_uppercase().as_str() {
            "MOCK" => Ok(Self::Mock),
            "LIVE" => Ok(Self::Live),
            other => bail!("VPN_MODE must be MOCK or LIVE, got '{other}'"),
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Mock => "MOCK",
            Self::Live => "LIVE",
        }
    }
}

#[derive(Clone, Debug)]
#[allow(dead_code)]
pub struct AppConfig {
    // 1. Application
    pub app_env: String,
    pub bind_addr: SocketAddr,
    pub cors_origin: String,

    // 2. Database
    pub database_url: String,

    // 3. VPN mode & flags
    pub vpn_mode: VpnMode,
    pub vpn_management_mode: String,
    pub vpn_read_only_mode: bool,

    // 4. WireGuard
    pub wireguard_interface: String,
    pub wireguard_port: u16,
    pub wireguard_subnet: String,
    pub wireguard_config_path: String,

    // 5. strongSwan IKEv2
    pub strongswan_connection: String,
    pub strongswan_subnet: String,
    pub strongswan_config_path: String,
    pub strongswan_secrets_path: String,

    // 6. Remote VPN server connection (for future LIVE mode)
    pub vpn_server_id: String,
    pub vpn_server_name: String,
    pub vpn_server_host: Option<String>,
    pub vpn_server_user: Option<String>,
    pub vpn_ssh_port: u16,
    pub vpn_ssh_key_path: Option<String>,
    pub vpn_ssh_strict_host_key_checking: bool,
    pub vpn_ssh_known_hosts_path: Option<String>,

    // 7. SSH tuning
    pub vpn_ssh_connect_timeout_ms: u64,
    pub vpn_ssh_keepalive_interval_ms: u64,
    pub vpn_ssh_max_retries: u32,

    // 8. Management permissions
    pub vpn_allow_user_create: bool,
    pub vpn_allow_user_delete: bool,
    pub vpn_allow_peer_revoke: bool,
    pub vpn_allow_service_restart: bool,

    // 9. Monitoring
    pub vpn_monitoring_enabled: bool,
    pub vpn_monitoring_interval_ms: u64,
    pub vpn_health_check_timeout_ms: u64,
    pub vpn_metrics_retention_days: u32,

    // 10. Security
    pub jwt_secret: String,
    pub session_secret: String,
    pub jwt_ttl_hours: i64,
    pub cookie_secure: bool,

    // 11. Admin bootstrap
    pub admin_email: String,
    pub admin_name: String,
    pub admin_password: String,

    // 12. Audit & logging
    pub vpn_audit_log_enabled: bool,
    pub vpn_command_log_enabled: bool,
    pub vpn_log_level: String,
    pub vpn_command_timeout_ms: u64,
    pub vpn_max_concurrent_commands: usize,
}

fn optional_env(key: &str) -> Option<String> {
    std::env::var(key)
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn bool_env(key: &str, default: bool) -> bool {
    std::env::var(key)
        .map(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "true" | "1" | "yes"))
        .unwrap_or(default)
}

fn parse_env<T: std::str::FromStr>(key: &str, default: T) -> Result<T>
where
    T::Err: std::fmt::Display,
{
    match std::env::var(key) {
        Ok(val) if !val.trim().is_empty() => val
            .trim()
            .parse::<T>()
            .map_err(|e| anyhow::anyhow!("invalid {key}='{val}': {e}")),
        _ => Ok(default),
    }
}

impl AppConfig {
    pub fn from_env() -> Result<Self> {
        let app_env = std::env::var("APP_ENV").unwrap_or_else(|_| "development".to_string());
        let host = std::env::var("HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
        let port = parse_env::<u16>("PORT", 8080)?;
        let bind_addr: SocketAddr = format!("{host}:{port}")
            .parse()
            .with_context(|| format!("invalid bind address {host}:{port}"))?;

        let database_url = if let Some(url) = optional_env("DATABASE_URL") {
            url
        } else if let Some(path) = optional_env("DATABASE_PATH") {
            format!("sqlite://{path}?mode=rwc")
        } else {
            "sqlite:///app/data/vpn_admin.db?mode=rwc".to_string()
        };

        let cors_origin = std::env::var("CORS_ORIGIN")
            .or_else(|_| std::env::var("FRONTEND_URL"))
            .unwrap_or_else(|_| "http://localhost:9000".to_string());
        let jwt_secret = std::env::var("JWT_SECRET")
            .unwrap_or_else(|_| "dev-only-secret-change-in-production".to_string());
        let session_secret =
            std::env::var("SESSION_SECRET").unwrap_or_else(|_| jwt_secret.clone());
        let jwt_ttl_hours = parse_env::<i64>("JWT_TTL_HOURS", 12)?;
        let cookie_secure = bool_env("COOKIE_SECURE", false);

        let vpn_mode = VpnMode::from_env_value(
            &std::env::var("VPN_MODE").unwrap_or_else(|_| "MOCK".to_string()),
        )?;
        let vpn_management_mode =
            std::env::var("VPN_MANAGEMENT_MODE").unwrap_or_else(|_| "MOCK".to_string());
        let vpn_read_only_mode = bool_env("VPN_READ_ONLY_MODE", false);

        let wireguard_interface =
            std::env::var("WIREGUARD_INTERFACE").unwrap_or_else(|_| "wg0".to_string());
        let wireguard_port = parse_env::<u16>("WIREGUARD_PORT", 51820)?;
        let wireguard_subnet =
            std::env::var("WIREGUARD_SUBNET").unwrap_or_else(|_| "10.8.0.0/24".to_string());
        let wireguard_config_path = std::env::var("WIREGUARD_CONFIG_PATH")
            .unwrap_or_else(|_| "/etc/wireguard/wg0.conf".to_string());

        let strongswan_connection =
            std::env::var("STRONGSWAN_CONNECTION").unwrap_or_else(|_| "ikev2-eap".to_string());
        let strongswan_subnet =
            std::env::var("STRONGSWAN_SUBNET").unwrap_or_else(|_| "10.20.0.0/24".to_string());
        let strongswan_config_path = std::env::var("STRONGSWAN_CONFIG_PATH")
            .unwrap_or_else(|_| "/etc/swanctl/swanctl.conf".to_string());
        let strongswan_secrets_path = std::env::var("STRONGSWAN_SECRETS_PATH")
            .unwrap_or_else(|_| "/etc/swanctl/conf.d/".to_string());

        let vpn_server_id =
            std::env::var("VPN_SERVER_ID").unwrap_or_else(|_| "primary-vpn-server".to_string());
        let vpn_server_name =
            std::env::var("VPN_SERVER_NAME").unwrap_or_else(|_| "Primary VPN Server".to_string());
        let vpn_server_host = optional_env("VPN_SERVER_HOST");
        let vpn_server_user = optional_env("VPN_SERVER_USER");
        let vpn_ssh_port = parse_env::<u16>("VPN_SSH_PORT", 22)?;
        let vpn_ssh_key_path = optional_env("VPN_SSH_KEY_PATH");
        let vpn_ssh_strict_host_key_checking =
            bool_env("VPN_SSH_STRICT_HOST_KEY_CHECKING", true);
        let vpn_ssh_known_hosts_path = optional_env("VPN_SSH_KNOWN_HOSTS_PATH");

        let vpn_ssh_connect_timeout_ms = parse_env::<u64>("VPN_SSH_CONNECT_TIMEOUT", 10_000)?;
        let vpn_ssh_keepalive_interval_ms =
            parse_env::<u64>("VPN_SSH_KEEPALIVE_INTERVAL", 30_000)?;
        let vpn_ssh_max_retries = parse_env::<u32>("VPN_SSH_MAX_RETRIES", 3)?;

        let vpn_allow_user_create = bool_env("VPN_ALLOW_USER_CREATE", true);
        let vpn_allow_user_delete = bool_env("VPN_ALLOW_USER_DELETE", true);
        let vpn_allow_peer_revoke = bool_env("VPN_ALLOW_PEER_REVOKE", true);
        let vpn_allow_service_restart = bool_env("VPN_ALLOW_SERVICE_RESTART", false);

        let vpn_monitoring_enabled = bool_env("VPN_MONITORING_ENABLED", true);
        let vpn_monitoring_interval_ms = parse_env::<u64>("VPN_MONITORING_INTERVAL", 30_000)?;
        let vpn_health_check_timeout_ms = parse_env::<u64>("VPN_HEALTH_CHECK_TIMEOUT", 10_000)?;
        let vpn_metrics_retention_days = parse_env::<u32>("VPN_METRICS_RETENTION_DAYS", 30)?;

        let admin_email = std::env::var("ADMIN_EMAIL")
            .unwrap_or_else(|_| "admin@tunnelgate.local".to_string());
        let admin_name = std::env::var("ADMIN_NAME")
            .unwrap_or_else(|_| "Network Admin".to_string());
        let admin_password = std::env::var("ADMIN_PASSWORD")
            .unwrap_or_else(|_| "ChangeMe123!".to_string());

        let vpn_audit_log_enabled = bool_env("VPN_AUDIT_LOG_ENABLED", true);
        let vpn_command_log_enabled = bool_env("VPN_COMMAND_LOG_ENABLED", true);
        let vpn_log_level = std::env::var("VPN_LOG_LEVEL").unwrap_or_else(|_| "info".to_string());
        let vpn_command_timeout_ms = parse_env::<u64>("VPN_COMMAND_TIMEOUT", 15_000)?;
        let vpn_max_concurrent_commands = parse_env::<usize>("VPN_MAX_CONCURRENT_COMMANDS", 5)?;

        Ok(Self {
            app_env,
            bind_addr,
            cors_origin,
            database_url,
            vpn_mode,
            vpn_management_mode,
            vpn_read_only_mode,
            wireguard_interface,
            wireguard_port,
            wireguard_subnet,
            wireguard_config_path,
            strongswan_connection,
            strongswan_subnet,
            strongswan_config_path,
            strongswan_secrets_path,
            vpn_server_id,
            vpn_server_name,
            vpn_server_host,
            vpn_server_user,
            vpn_ssh_port,
            vpn_ssh_key_path,
            vpn_ssh_strict_host_key_checking,
            vpn_ssh_known_hosts_path,
            vpn_ssh_connect_timeout_ms,
            vpn_ssh_keepalive_interval_ms,
            vpn_ssh_max_retries,
            vpn_allow_user_create,
            vpn_allow_user_delete,
            vpn_allow_peer_revoke,
            vpn_allow_service_restart,
            vpn_monitoring_enabled,
            vpn_monitoring_interval_ms,
            vpn_health_check_timeout_ms,
            vpn_metrics_retention_days,
            jwt_secret,
            session_secret,
            jwt_ttl_hours,
            cookie_secure,
            admin_email,
            admin_name,
            admin_password,
            vpn_audit_log_enabled,
            vpn_command_log_enabled,
            vpn_log_level,
            vpn_command_timeout_ms,
            vpn_max_concurrent_commands,
        })
    }
}
