import { Lock, ShieldCheck } from "lucide-react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardTabs } from "@/components/DashboardTabs";
import { LogoutButton } from "@/components/LogoutButton";
import {
  AuthResponse,
  getInternalApiUrl,
  PublicConfig,
  VpnUser,
  VpnUserListResponse,
} from "@/lib/api";

async function loadSession(token: string): Promise<AuthResponse | null> {
  try {
    const res = await fetch(`${getInternalApiUrl()}/api/auth/me`, {
      headers: { Cookie: `tg_session=${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as AuthResponse;
  } catch {
    return null;
  }
}

async function loadVpnUsers(token: string): Promise<VpnUser[]> {
  try {
    const res = await fetch(`${getInternalApiUrl()}/api/vpn-users`, {
      headers: { Cookie: `tg_session=${token}` },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as VpnUserListResponse;
    return data.users;
  } catch {
    return [];
  }
}

async function loadPublicConfig(token: string): Promise<PublicConfig | null> {
  try {
    const res = await fetch(`${getInternalApiUrl()}/api/config/public`, {
      headers: { Cookie: `tg_session=${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicConfig;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("tg_session");
  if (!sessionCookie) {
    redirect("/login");
  }

  const [auth, users, config] = await Promise.all([
    loadSession(sessionCookie.value),
    loadVpnUsers(sessionCookie.value),
    loadPublicConfig(sessionCookie.value),
  ]);

  if (!auth) {
    redirect("/login");
  }

  const { admin } = auth;

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border-strong bg-canvas">
              <ShieldCheck className="h-4.5 w-4.5 text-signal" strokeWidth={1.75} />
            </div>
            <span className="font-display text-base font-semibold tracking-tight">
              Tunnelgate
            </span>
            {config && (
              <div className="hidden items-center gap-1.5 sm:flex">
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                    config.vpn_mode === "LIVE"
                      ? "border-signal/50 bg-signal/15 text-ink"
                      : "border-border-strong bg-canvas text-ink-muted"
                  }`}
                >
                  {config.vpn_mode}
                </span>
                {config.permissions.read_only_mode && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border-strong bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                    <Lock className="h-3 w-3" strokeWidth={2} />
                    Read-only
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight">{admin.name}</p>
              <p className="text-xs text-ink-muted leading-tight">{admin.email}</p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <DashboardTabs initialUsers={users} config={config} />
      </main>
    </div>
  );
}
