export type AdminUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  created_at: string;
  last_login_at: string | null;
};

export type AuthResponse = {
  admin: AdminUser;
};

export type HealthResponse = {
  status: string;
  service: string;
  database: string;
  vpn_mode: "MOCK" | "LIVE";
  version: string;
};

export type PublicConfig = {
  app_env: string;
  vpn_mode: "MOCK" | "LIVE";
  vpn_management_mode: string;
  wireguard: {
    interface: string;
    port: number;
    subnet: string;
    config_path: string;
  };
  strongswan: {
    connection: string;
    subnet: string;
    config_path: string;
    secrets_path: string;
  };
  server: {
    id: string;
    name: string;
    ssh_configured: boolean;
    ssh_port: number;
    strict_host_key_checking: boolean;
  };
  permissions: {
    read_only_mode: boolean;
    allow_user_create: boolean;
    allow_user_delete: boolean;
    allow_peer_revoke: boolean;
    allow_service_restart: boolean;
  };
  monitoring: {
    enabled: boolean;
    interval_ms: number;
    health_check_timeout_ms: number;
    retention_days: number;
  };
  audit: {
    audit_log_enabled: boolean;
    command_log_enabled: boolean;
    log_level: string;
    command_timeout_ms: number;
    max_concurrent_commands: number;
  };
};

export type VpnUser = {
  id: string;
  username: string;
  email: string | null;
  full_name: string | null;
  status: "active" | "suspended" | "revoked";
  bandwidth_limit_mb: number | null;
  max_devices: number;
  notes: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  peer_count: number;
  has_credentials: boolean;
};

export type VpnUserListResponse = {
  users: VpnUser[];
};

export type VpnUserResponse = {
  user: VpnUser;
};

export function getPublicApiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
}

export function getInternalApiUrl(): string {
  return (
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:8080"
  );
}
