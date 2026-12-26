"use client";

import { Settings2, Users } from "lucide-react";
import { useState } from "react";
import { ConfigOverview } from "@/components/ConfigOverview";
import { VpnUsersPanel } from "@/components/VpnUsersPanel";
import { PublicConfig, VpnUser } from "@/lib/api";

type TabKey = "users" | "config";

export function DashboardTabs({
  initialUsers,
  config,
}: {
  initialUsers: VpnUser[];
  config: PublicConfig | null;
}) {
  const [activeTab, setActiveTab] = useState<TabKey>("users");

  return (
    <div className="space-y-8">
      <nav
        aria-label="Dashboard sections"
        className="flex items-center gap-1 border-b border-border"
      >
        <button
          type="button"
          onClick={() => setActiveTab("users")}
          className={`relative inline-flex h-11 items-center gap-2 px-3.5 text-sm font-medium transition-colors duration-150 ${
            activeTab === "users"
              ? "text-ink"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          <Users className="h-4 w-4" strokeWidth={1.75} />
          <span>VPN users</span>
          {activeTab === "users" && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-signal" />
          )}
        </button>

        {config && (
          <button
            type="button"
            onClick={() => setActiveTab("config")}
            className={`relative inline-flex h-11 items-center gap-2 px-3.5 text-sm font-medium transition-colors duration-150 ${
              activeTab === "config"
                ? "text-ink"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <Settings2 className="h-4 w-4" strokeWidth={1.75} />
            <span>Configuration</span>
            {activeTab === "config" && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-signal" />
            )}
          </button>
        )}
      </nav>

      {activeTab === "users" ? (
        <VpnUsersPanel
          initialUsers={initialUsers}
          permissions={config?.permissions}
        />
      ) : config ? (
        <ConfigOverview config={config} />
      ) : null}
    </div>
  );
}
