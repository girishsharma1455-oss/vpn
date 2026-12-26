-- Tunnelgate VPN Admin Panel — Initial normalized SQLite schema
-- Enables all 12 core tables with foreign keys, CHECK constraints, UNIQUE constraints, and indexes.

PRAGMA foreign_keys = ON;

-- 1. admins
CREATE TABLE IF NOT EXISTS admins (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'admin', 'viewer')),
    password_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL,
    last_login_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_admins_is_active ON admins(is_active);

-- 2. admin_sessions
CREATE TABLE IF NOT EXISTS admin_sessions (
    id TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL,
    token_id TEXT NOT NULL UNIQUE,
    ip_address TEXT,
    user_agent TEXT,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin_id ON admin_sessions(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at ON admin_sessions(expires_at);

-- 3. vpn_users
CREATE TABLE IF NOT EXISTS vpn_users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT UNIQUE,
    full_name TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
    bandwidth_limit_mb INTEGER CHECK (bandwidth_limit_mb IS NULL OR bandwidth_limit_mb > 0),
    max_devices INTEGER NOT NULL DEFAULT 3 CHECK (max_devices >= 1 AND max_devices <= 50),
    notes TEXT,
    expires_at TEXT,
    created_by_admin_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (created_by_admin_id) REFERENCES admins(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_vpn_users_status ON vpn_users(status);
CREATE INDEX IF NOT EXISTS idx_vpn_users_created_at ON vpn_users(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vpn_users_created_by ON vpn_users(created_by_admin_id);

-- 4. vpn_credentials
CREATE TABLE IF NOT EXISTS vpn_credentials (
    id TEXT PRIMARY KEY,
    vpn_user_id TEXT NOT NULL,
    auth_type TEXT NOT NULL CHECK (auth_type IN ('password', 'psk', 'token')),
    secret_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    rotated_at TEXT,
    expires_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (vpn_user_id) REFERENCES vpn_users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_vpn_credentials_user_id ON vpn_credentials(vpn_user_id);
CREATE INDEX IF NOT EXISTS idx_vpn_credentials_active ON vpn_credentials(vpn_user_id, is_active);

-- 5. vpn_servers
CREATE TABLE IF NOT EXISTS vpn_servers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    region TEXT NOT NULL,
    hostname TEXT NOT NULL,
    public_ip TEXT NOT NULL,
    listen_port INTEGER NOT NULL DEFAULT 51820 CHECK (listen_port BETWEEN 1 AND 65535),
    protocol TEXT NOT NULL DEFAULT 'wireguard' CHECK (protocol IN ('wireguard', 'openvpn', 'ikev2')),
    subnet_cidr TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'offline', 'maintenance', 'degraded')),
    max_peers INTEGER NOT NULL DEFAULT 250 CHECK (max_peers > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_vpn_servers_region ON vpn_servers(region);
CREATE INDEX IF NOT EXISTS idx_vpn_servers_status ON vpn_servers(status);

-- 6. vpn_peers
CREATE TABLE IF NOT EXISTS vpn_peers (
    id TEXT PRIMARY KEY,
    vpn_user_id TEXT NOT NULL,
    server_id TEXT NOT NULL,
    device_name TEXT NOT NULL,
    public_key TEXT NOT NULL UNIQUE,
    assigned_ip TEXT NOT NULL,
    allowed_ips TEXT NOT NULL DEFAULT '0.0.0.0/0, ::/0',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled', 'revoked')),
    last_handshake_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (server_id, assigned_ip),
    FOREIGN KEY (vpn_user_id) REFERENCES vpn_users(id) ON DELETE CASCADE,
    FOREIGN KEY (server_id) REFERENCES vpn_servers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_vpn_peers_user_id ON vpn_peers(vpn_user_id);
CREATE INDEX IF NOT EXISTS idx_vpn_peers_server_id ON vpn_peers(server_id);
CREATE INDEX IF NOT EXISTS idx_vpn_peers_status ON vpn_peers(status);

-- 7. vpn_sessions
CREATE TABLE IF NOT EXISTS vpn_sessions (
    id TEXT PRIMARY KEY,
    vpn_user_id TEXT NOT NULL,
    peer_id TEXT,
    server_id TEXT NOT NULL,
    client_ip TEXT,
    virtual_ip TEXT,
    bytes_sent INTEGER NOT NULL DEFAULT 0 CHECK (bytes_sent >= 0),
    bytes_received INTEGER NOT NULL DEFAULT 0 CHECK (bytes_received >= 0),
    status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'terminated')),
    started_at TEXT NOT NULL,
    ended_at TEXT,
    disconnect_reason TEXT,
    FOREIGN KEY (vpn_user_id) REFERENCES vpn_users(id) ON DELETE CASCADE,
    FOREIGN KEY (peer_id) REFERENCES vpn_peers(id) ON DELETE SET NULL,
    FOREIGN KEY (server_id) REFERENCES vpn_servers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_vpn_sessions_user_id ON vpn_sessions(vpn_user_id);
CREATE INDEX IF NOT EXISTS idx_vpn_sessions_server_id ON vpn_sessions(server_id);
CREATE INDEX IF NOT EXISTS idx_vpn_sessions_peer_id ON vpn_sessions(peer_id);
CREATE INDEX IF NOT EXISTS idx_vpn_sessions_status ON vpn_sessions(status);
CREATE INDEX IF NOT EXISTS idx_vpn_sessions_started_at ON vpn_sessions(started_at DESC);

-- 8. traffic_statistics
CREATE TABLE IF NOT EXISTS traffic_statistics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    server_id TEXT NOT NULL,
    vpn_user_id TEXT,
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    bytes_in INTEGER NOT NULL DEFAULT 0 CHECK (bytes_in >= 0),
    bytes_out INTEGER NOT NULL DEFAULT 0 CHECK (bytes_out >= 0),
    packets_in INTEGER NOT NULL DEFAULT 0 CHECK (packets_in >= 0),
    packets_out INTEGER NOT NULL DEFAULT 0 CHECK (packets_out >= 0),
    peak_connections INTEGER NOT NULL DEFAULT 0 CHECK (peak_connections >= 0),
    created_at TEXT NOT NULL,
    FOREIGN KEY (server_id) REFERENCES vpn_servers(id) ON DELETE CASCADE,
    FOREIGN KEY (vpn_user_id) REFERENCES vpn_users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_traffic_stats_server_period ON traffic_statistics(server_id, period_start DESC);
CREATE INDEX IF NOT EXISTS idx_traffic_stats_user_period ON traffic_statistics(vpn_user_id, period_start DESC);

-- 9. vpn_certificates
CREATE TABLE IF NOT EXISTS vpn_certificates (
    id TEXT PRIMARY KEY,
    vpn_user_id TEXT,
    server_id TEXT,
    common_name TEXT NOT NULL,
    serial_number TEXT NOT NULL UNIQUE,
    fingerprint_sha256 TEXT NOT NULL UNIQUE,
    cert_type TEXT NOT NULL CHECK (cert_type IN ('ca', 'server', 'client')),
    status TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'revoked', 'expired')),
    issued_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    revoked_reason TEXT,
    FOREIGN KEY (vpn_user_id) REFERENCES vpn_users(id) ON DELETE CASCADE,
    FOREIGN KEY (server_id) REFERENCES vpn_servers(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_vpn_certs_user_id ON vpn_certificates(vpn_user_id);
CREATE INDEX IF NOT EXISTS idx_vpn_certs_server_id ON vpn_certificates(server_id);
CREATE INDEX IF NOT EXISTS idx_vpn_certs_status ON vpn_certificates(status);
CREATE INDEX IF NOT EXISTS idx_vpn_certs_expires_at ON vpn_certificates(expires_at);

-- 10. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id TEXT,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    details_json TEXT,
    ip_address TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_admin_id ON audit_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- 11. server_metrics
CREATE TABLE IF NOT EXISTS server_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    server_id TEXT NOT NULL,
    cpu_percent REAL NOT NULL CHECK (cpu_percent >= 0 AND cpu_percent <= 100),
    memory_percent REAL NOT NULL CHECK (memory_percent >= 0 AND memory_percent <= 100),
    disk_percent REAL NOT NULL CHECK (disk_percent >= 0 AND disk_percent <= 100),
    load_avg_1m REAL CHECK (load_avg_1m IS NULL OR load_avg_1m >= 0),
    active_peers INTEGER NOT NULL DEFAULT 0 CHECK (active_peers >= 0),
    rx_bps INTEGER NOT NULL DEFAULT 0 CHECK (rx_bps >= 0),
    tx_bps INTEGER NOT NULL DEFAULT 0 CHECK (tx_bps >= 0),
    recorded_at TEXT NOT NULL,
    FOREIGN KEY (server_id) REFERENCES vpn_servers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_server_metrics_server_recorded ON server_metrics(server_id, recorded_at DESC);

-- 12. server_services
CREATE TABLE IF NOT EXISTS server_services (
    id TEXT PRIMARY KEY,
    server_id TEXT NOT NULL,
    service_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'stopped', 'degraded', 'failed')),
    version TEXT,
    uptime_seconds INTEGER NOT NULL DEFAULT 0 CHECK (uptime_seconds >= 0),
    last_checked_at TEXT NOT NULL,
    UNIQUE (server_id, service_name),
    FOREIGN KEY (server_id) REFERENCES vpn_servers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_server_services_server_id ON server_services(server_id);
CREATE INDEX IF NOT EXISTS idx_server_services_status ON server_services(status);
