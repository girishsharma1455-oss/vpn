import { PublicConfig } from "@/lib/api";

function formatSeconds(ms: number): string {
  if (ms % 1000 === 0) return `${ms / 1000}s`;
  return `${ms}ms`;
}

function FlagBadge({ enabled, trueLabel = "Enabled", falseLabel = "Disabled" }: {
  enabled: boolean;
  trueLabel?: string;
  falseLabel?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${
        enabled
          ? "border-live/35 bg-live/12 text-live"
          : "border-border-strong bg-canvas text-ink-muted"
      }`}
    >
      {enabled ? trueLabel : falseLabel}
    </span>
  );
}

function ConfigSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border bg-surface p-5">
      <div className="mb-4 border-b border-border pb-3">
        <h2 className="font-display text-base font-medium text-ink">{title}</h2>
        <p className="mt-0.5 text-xs text-ink-muted">{description}</p>
      </div>
      <dl className="space-y-3 text-sm">{children}</dl>
    </section>
  );
}

function ConfigRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="text-right font-medium text-ink tabular-nums break-all">
        {value}
      </dd>
    </div>
  );
}

export function ConfigOverview({ config }: { config: PublicConfig }) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
          Configuration
        </h1>
        <p className="text-sm text-ink-muted">
          Read-only view of active runtime settings loaded from <code className="rounded bg-surface px-1.5 py-0.5 text-xs text-ink/90">backend/.env</code>. Secrets and keys are never exposed.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ConfigSection
          title="Mode and permissions"
          description="Operational guardrails enforced by the Rust API."
        >
          <ConfigRow label="Environment" value={config.app_env} />
          <ConfigRow
            label="VPN mode"
            value={
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${
                  config.vpn_mode === "LIVE"
                    ? "border-signal/50 bg-signal/15 text-ink"
                    : "border-border-strong bg-canvas text-ink-muted"
                }`}
              >
                {config.vpn_mode}
              </span>
            }
          />
          <ConfigRow label="Management mode" value={config.vpn_management_mode} />
          <ConfigRow
            label="Read-only mode"
            value={
              <FlagBadge
                enabled={!config.permissions.read_only_mode}
                trueLabel="Writable"
                falseLabel="Read-only"
              />
            }
          />
          <ConfigRow
            label="Create VPN users"
            value={<FlagBadge enabled={config.permissions.allow_user_create} />}
          />
          <ConfigRow
            label="Delete VPN users"
            value={<FlagBadge enabled={config.permissions.allow_user_delete} />}
          />
          <ConfigRow
            label="Revoke peers"
            value={<FlagBadge enabled={config.permissions.allow_peer_revoke} />}
          />
          <ConfigRow
            label="Restart services"
            value={<FlagBadge enabled={config.permissions.allow_service_restart} />}
          />
        </ConfigSection>

        <ConfigSection
          title="Server connection"
          description="Remote gateway target used when VPN mode is LIVE."
        >
          <ConfigRow label="Server ID" value={config.server.id} />
          <ConfigRow label="Display name" value={config.server.name} />
          <ConfigRow
            label="SSH credentials"
            value={
              <FlagBadge
                enabled={config.server.ssh_configured}
                trueLabel="Configured"
                falseLabel="Not configured"
              />
            }
          />
          <ConfigRow label="SSH port" value={config.server.ssh_port} />
          <ConfigRow
            label="Strict host key check"
            value={
              <FlagBadge
                enabled={config.server.strict_host_key_checking}
                trueLabel="Required"
                falseLabel="Off"
              />
            }
          />
        </ConfigSection>

        <ConfigSection
          title="WireGuard"
          description="Interface and subnet settings for WireGuard tunnels."
        >
          <ConfigRow label="Interface" value={config.wireguard.interface} />
          <ConfigRow label="Listen port" value={config.wireguard.port} />
          <ConfigRow label="Subnet CIDR" value={config.wireguard.subnet} />
          <ConfigRow label="Config path" value={config.wireguard.config_path} />
        </ConfigSection>

        <ConfigSection
          title="strongSwan IKEv2"
          description="Connection profile and swanctl paths."
        >
          <ConfigRow label="Connection" value={config.strongswan.connection} />
          <ConfigRow label="Subnet CIDR" value={config.strongswan.subnet} />
          <ConfigRow label="Config path" value={config.strongswan.config_path} />
          <ConfigRow label="Secrets directory" value={config.strongswan.secrets_path} />
        </ConfigSection>

        <ConfigSection
          title="Monitoring"
          description="Health polling intervals and metric retention."
        >
          <ConfigRow
            label="Monitoring"
            value={<FlagBadge enabled={config.monitoring.enabled} />}
          />
          <ConfigRow
            label="Polling interval"
            value={formatSeconds(config.monitoring.interval_ms)}
          />
          <ConfigRow
            label="Health timeout"
            value={formatSeconds(config.monitoring.health_check_timeout_ms)}
          />
          <ConfigRow
            label="Retention"
            value={`${config.monitoring.retention_days} days`}
          />
        </ConfigSection>

        <ConfigSection
          title="Audit and logging"
          description="Command guardrails and audit trail settings."
        >
          <ConfigRow
            label="Audit log"
            value={<FlagBadge enabled={config.audit.audit_log_enabled} />}
          />
          <ConfigRow
            label="Command log"
            value={<FlagBadge enabled={config.audit.command_log_enabled} />}
          />
          <ConfigRow label="Log level" value={config.audit.log_level} />
          <ConfigRow
            label="Command timeout"
            value={formatSeconds(config.audit.command_timeout_ms)}
          />
          <ConfigRow
            label="Max concurrent commands"
            value={config.audit.max_concurrent_commands}
          />
        </ConfigSection>
      </div>
    </div>
  );
}
