import { ShieldCheck } from "lucide-react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { TopologyCanvas } from "@/components/TopologyCanvas";
import { getInternalApiUrl, HealthResponse } from "@/lib/api";

async function getHealth(): Promise<HealthResponse | null> {
  try {
    const res = await fetch(`${getInternalApiUrl()}/health`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as HealthResponse;
  } catch {
    return null;
  }
}

export default async function LoginPage() {
  const cookieStore = await cookies();
  const session = cookieStore.get("tg_session");

  if (session) {
    try {
      const res = await fetch(`${getInternalApiUrl()}/api/auth/me`, {
        headers: { Cookie: `tg_session=${session.value}` },
        cache: "no-store",
      });
      if (res.ok) {
        redirect("/");
      }
    } catch {
      // Ignore and show login screen.
    }
  }

  const health = await getHealth();
  const online = health?.status === "ok";

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.15fr_0.85fr]">
      {/* Left architectural topology panel */}
      <section className="relative hidden flex-col justify-between border-r border-border bg-canvas px-12 py-10 lg:flex">
        <header className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border-strong bg-surface">
            <ShieldCheck className="h-4.5 w-4.5 text-signal" strokeWidth={1.75} />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight text-ink">
            Tunnelgate
          </span>
        </header>

        <div className="flex flex-col items-start gap-8">
          <TopologyCanvas />
          <div className="max-w-md space-y-2.5">
            <h2 className="font-display text-2xl font-medium tracking-tight text-ink text-balance">
              Manage gateways, encrypted routes, and operator access from one control plane.
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted text-pretty">
              Built on a Rust API with SQLite state persistence so deployments stay predictable and self-contained.
            </p>
          </div>
        </div>

        <footer className="flex items-center gap-2.5 text-xs text-ink-muted tabular-nums">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              online ? "bg-live" : "bg-danger"
            }`}
            aria-hidden="true"
          />
          <span>
            {online
              ? `Control plane online (v${health?.version ?? "0.1.0"})`
              : "Control plane unreachable"}
          </span>
        </footer>
      </section>

      {/* Right sign-in surface */}
      <section className="flex flex-col justify-between bg-surface px-6 py-8 sm:px-12 lg:px-16 lg:py-10">
        {/* Mobile-only header */}
        <header className="flex items-center justify-between lg:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border-strong bg-canvas">
              <ShieldCheck className="h-4.5 w-4.5 text-signal" strokeWidth={1.75} />
            </div>
            <span className="font-display text-lg font-semibold tracking-tight text-ink">
              Tunnelgate
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                online ? "bg-live" : "bg-danger"
              }`}
              aria-hidden="true"
            />
            <span>{online ? "Online" : "Offline"}</span>
          </div>
        </header>

        <div className="mx-auto my-auto w-full max-w-[360px] py-12 lg:py-0">
          <div className="space-y-2 mb-8">
            <h1 className="font-display text-[1.75rem] font-semibold tracking-tight text-ink text-balance">
              Sign in
            </h1>
            <p className="text-sm text-ink-muted text-pretty">
              Enter your administrator credentials to access the VPN console.
            </p>
          </div>

          <LoginForm />

          <div className="mt-8 border-t border-border pt-5 text-xs text-ink-muted leading-relaxed">
            <p className="text-ink/80 font-medium mb-1">Local dev account</p>
            <p>
              Email: <code className="rounded bg-canvas px-1.5 py-0.5 text-ink/90">admin@tunnelgate.local</code>
            </p>
            <p className="mt-1">
              Password: <code className="rounded bg-canvas px-1.5 py-0.5 text-ink/90">ChangeMe123!</code>
            </p>
          </div>
        </div>

        <footer className="text-xs text-ink-muted">
          Tunnelgate Admin Portal
        </footer>
      </section>
    </main>
  );
}
