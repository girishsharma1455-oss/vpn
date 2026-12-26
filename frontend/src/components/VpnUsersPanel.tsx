"use client";

import {
  Eye,
  EyeOff,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { getPublicApiUrl, PublicConfig, VpnUser, VpnUserResponse } from "@/lib/api";

function generatePassword(length = 16): string {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*-_";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function statusStyles(status: VpnUser["status"]): string {
  switch (status) {
    case "active":
      return "border-live/35 bg-live/12 text-live";
    case "suspended":
      return "border-border-strong bg-surface-raised text-ink-muted";
    case "revoked":
      return "border-danger/35 bg-danger/12 text-danger";
  }
}

export function VpnUsersPanel({
  initialUsers,
  permissions,
}: {
  initialUsers: VpnUser[];
  permissions?: PublicConfig["permissions"];
}) {
  const readOnly = permissions?.read_only_mode ?? false;
  const canCreate = !readOnly && (permissions?.allow_user_create ?? true);
  const canDelete = !readOnly && (permissions?.allow_user_delete ?? true);
  const canToggleStatus = !readOnly;
  const [users, setUsers] = useState<VpnUser[]>(initialUsers);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  // Form state
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [maxDevices, setMaxDevices] = useState("3");
  const [bandwidthLimit, setBandwidthLimit] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isModalOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isModalOpen]);

  function openModal() {
    setFormError(null);
    setUsername("");
    setFullName("");
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setMaxDevices("3");
    setBandwidthLimit("");
    setNotes("");
    setIsModalOpen(true);
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const cleanUsername = username.trim().toLowerCase();
    if (cleanUsername.length < 3) {
      setFormError("Username must be at least 3 characters.");
      return;
    }
    if (password.length < 8) {
      setFormError("VPN password must be at least 8 characters.");
      return;
    }

    const parsedDevices = Number(maxDevices);
    if (!Number.isInteger(parsedDevices) || parsedDevices < 1 || parsedDevices > 50) {
      setFormError("Max devices must be a whole number between 1 and 50.");
      return;
    }

    const parsedBandwidth = bandwidthLimit.trim()
      ? Number(bandwidthLimit.trim())
      : null;
    if (
      parsedBandwidth !== null &&
      (!Number.isInteger(parsedBandwidth) || parsedBandwidth <= 0)
    ) {
      setFormError("Bandwidth limit must be a positive whole number in MB.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(`${getPublicApiUrl()}/api/vpn-users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          username: cleanUsername,
          password,
          full_name: fullName.trim() || null,
          email: email.trim() || null,
          max_devices: parsedDevices,
          bandwidth_limit_mb: parsedBandwidth,
          notes: notes.trim() || null,
        }),
      });

      if (!response.ok) {
        const err = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setFormError(err?.error || "Could not create VPN user.");
        return;
      }

      const data = (await response.json()) as VpnUserResponse;
      setUsers((prev) => [data.user, ...prev]);
      setIsModalOpen(false);
    } catch {
      setFormError("Could not reach the backend API.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleStatus(user: VpnUser) {
    const nextStatus = user.status === "active" ? "suspended" : "active";
    setBusyId(user.id);
    setPageError(null);

    try {
      const response = await fetch(
        `${getPublicApiUrl()}/api/vpn-users/${user.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ status: nextStatus }),
        }
      );

      if (!response.ok) {
        const err = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setPageError(err?.error || "Failed to update user status.");
        return;
      }

      const data = (await response.json()) as VpnUserResponse;
      setUsers((prev) => prev.map((u) => (u.id === user.id ? data.user : u)));
    } catch {
      setPageError("Could not reach the backend API.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(userId: string) {
    setBusyId(userId);
    setPageError(null);

    try {
      const response = await fetch(
        `${getPublicApiUrl()}/api/vpn-users/${userId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      if (!response.ok && response.status !== 204) {
        const err = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setPageError(err?.error || "Failed to delete VPN user.");
        return;
      }

      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setConfirmDeleteId(null);
    } catch {
      setPageError("Could not reach the backend API.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
            VPN users
          </h1>
          <p className="text-sm text-ink-muted">
            Provision user accounts, device limits, and credentials stored in SQLite.
          </p>
        </div>

        <button
          type="button"
          onClick={openModal}
          disabled={!canCreate}
          title={
            canCreate
              ? "Create a new VPN user"
              : "Disabled by server configuration"
          }
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md bg-signal px-4 text-sm font-medium text-ink transition-[background-color,transform] duration-150 hover:bg-signal-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          <span>Create VPN user</span>
        </button>
      </div>

      {readOnly && (
        <div className="rounded-md border border-border-strong bg-surface px-4 py-3 text-sm text-ink-muted">
          Read-only mode is enabled in <code className="rounded bg-canvas px-1.5 py-0.5 text-xs text-ink/90">backend/.env</code>. Creating, suspending, and deleting VPN users are locked.
        </div>
      )}

      {pageError && (
        <div
          role="alert"
          className="rounded-md border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-ink"
        >
          {pageError}
        </div>
      )}

      {users.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-lg border border-border bg-surface px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border-strong bg-canvas">
            <Users className="h-5 w-5 text-ink-muted" strokeWidth={1.75} />
          </div>
          <h2 className="mt-4 font-display text-lg font-medium text-ink">
            No VPN users yet
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-ink-muted text-pretty">
            Create your first VPN user to store credentials and prepare peer access.
          </p>
          <button
            type="button"
            onClick={openModal}
            disabled={!canCreate}
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-md bg-signal px-4 text-sm font-medium text-ink transition-[background-color,transform] duration-150 hover:bg-signal-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <UserPlus className="h-4 w-4" strokeWidth={1.75} />
            <span>Create VPN user</span>
          </button>
        </section>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-border bg-canvas/50 text-xs font-medium text-ink-muted">
                <tr>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Max devices</th>
                  <th className="px-5 py-3.5">Bandwidth limit</th>
                  <th className="px-5 py-3.5">Created</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users.map((user) => {
                  const isBusy = busyId === user.id;
                  const isConfirming = confirmDeleteId === user.id;

                  return (
                    <tr
                      key={user.id}
                      className="transition-colors duration-100 hover:bg-surface-raised/50"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-ink">{user.username}</p>
                        {(user.full_name || user.email) && (
                          <p className="text-xs text-ink-muted">
                            {[user.full_name, user.email]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${statusStyles(
                            user.status
                          )}`}
                        >
                          {user.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 tabular-nums text-ink">
                        {user.peer_count} / {user.max_devices}
                      </td>
                      <td className="px-5 py-3.5 tabular-nums text-ink-muted">
                        {user.bandwidth_limit_mb
                          ? `${user.bandwidth_limit_mb} MB`
                          : "Unlimited"}
                      </td>
                      <td className="px-5 py-3.5 tabular-nums text-ink-muted">
                        {formatDate(user.created_at)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {isConfirming ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDelete(user.id)}
                                className="h-8 rounded-md bg-danger px-2.5 text-xs font-medium text-ink transition-opacity hover:opacity-90 disabled:opacity-50"
                              >
                                {isBusy ? "Deleting" : "Confirm"}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-8 rounded-md border border-border px-2.5 text-xs text-ink-muted hover:text-ink"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isBusy || !canToggleStatus}
                                onClick={() => handleToggleStatus(user)}
                                aria-label={
                                  user.status === "active"
                                    ? `Suspend ${user.username}`
                                    : `Activate ${user.username}`
                                }
                                title={
                                  user.status === "active"
                                    ? "Suspend user"
                                    : "Activate user"
                                }
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-ink-muted transition-colors duration-150 hover:border-border-strong hover:text-ink disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : user.status === "active" ? (
                                  <Pause className="h-3.5 w-3.5" strokeWidth={1.75} />
                                ) : (
                                  <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy || !canDelete}
                                onClick={() => setConfirmDeleteId(user.id)}
                                aria-label={`Delete ${user.username}`}
                                title="Delete user"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-ink-muted transition-colors duration-150 hover:border-danger/50 hover:text-danger disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create VPN User Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-vpn-user-title"
            className="w-full max-w-lg rounded-lg border border-border-strong bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <h2
                  id="create-vpn-user-title"
                  className="font-display text-lg font-semibold text-ink"
                >
                  Create VPN user
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Account details and Argon2-hashed credentials are saved to SQLite.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close dialog"
                className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-raised hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-5 space-y-4" noValidate>
              {formError && (
                <div
                  role="alert"
                  className="rounded-md border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm text-ink"
                >
                  {formError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="vpn-username"
                    className="block text-sm font-medium text-ink"
                  >
                    Username
                  </label>
                  <input
                    id="vpn-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="alice.chen"
                    className="h-10 w-full rounded-md border border-border bg-canvas px-3 text-sm text-ink placeholder:text-ink-muted/60 outline-none transition-[border-color,box-shadow] duration-150 focus:border-signal focus:ring-2 focus:ring-signal/25"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="vpn-fullname"
                    className="block text-sm font-medium text-ink"
                  >
                    Full name <span className="text-ink-muted font-normal">(optional)</span>
                  </label>
                  <input
                    id="vpn-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alice Chen"
                    className="h-10 w-full rounded-md border border-border bg-canvas px-3 text-sm text-ink placeholder:text-ink-muted/60 outline-none transition-[border-color,box-shadow] duration-150 focus:border-signal focus:ring-2 focus:ring-signal/25"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="vpn-email"
                  className="block text-sm font-medium text-ink"
                >
                  Email <span className="text-ink-muted font-normal">(optional)</span>
                </label>
                <input
                  id="vpn-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alice@company.com"
                  className="h-10 w-full rounded-md border border-border bg-canvas px-3 text-sm text-ink placeholder:text-ink-muted/60 outline-none transition-[border-color,box-shadow] duration-150 focus:border-signal focus:ring-2 focus:ring-signal/25"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="vpn-password"
                    className="block text-sm font-medium text-ink"
                  >
                    VPN password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPassword(generatePassword());
                      setShowPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-signal transition-colors hover:text-signal-hover"
                  >
                    <RefreshCw className="h-3 w-3" strokeWidth={2} />
                    <span>Generate</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="vpn-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="h-10 w-full rounded-md border border-border bg-canvas pl-3 pr-10 text-sm text-ink placeholder:text-ink-muted/60 outline-none transition-[border-color,box-shadow] duration-150 focus:border-signal focus:ring-2 focus:ring-signal/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center text-ink-muted hover:text-ink"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="vpn-devices"
                    className="block text-sm font-medium text-ink"
                  >
                    Max devices
                  </label>
                  <input
                    id="vpn-devices"
                    type="number"
                    min={1}
                    max={50}
                    value={maxDevices}
                    onChange={(e) => setMaxDevices(e.target.value)}
                    className="h-10 w-full rounded-md border border-border bg-canvas px-3 text-sm tabular-nums text-ink outline-none transition-[border-color,box-shadow] duration-150 focus:border-signal focus:ring-2 focus:ring-signal/25"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="vpn-bandwidth"
                    className="block text-sm font-medium text-ink"
                  >
                    Bandwidth limit (MB)
                  </label>
                  <input
                    id="vpn-bandwidth"
                    type="number"
                    min={1}
                    placeholder="Unlimited"
                    value={bandwidthLimit}
                    onChange={(e) => setBandwidthLimit(e.target.value)}
                    className="h-10 w-full rounded-md border border-border bg-canvas px-3 text-sm tabular-nums text-ink placeholder:text-ink-muted/60 outline-none transition-[border-color,box-shadow] duration-150 focus:border-signal focus:ring-2 focus:ring-signal/25"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="vpn-notes"
                  className="block text-sm font-medium text-ink"
                >
                  Notes <span className="text-ink-muted font-normal">(optional)</span>
                </label>
                <textarea
                  id="vpn-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Team, location, or access notes"
                  className="w-full rounded-md border border-border bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 outline-none transition-[border-color,box-shadow] duration-150 focus:border-signal focus:ring-2 focus:ring-signal/25"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-10 rounded-md border border-border px-4 text-sm font-medium text-ink-muted transition-colors hover:border-border-strong hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex h-10 items-center gap-2 rounded-md bg-signal px-4 text-sm font-medium text-ink transition-[background-color,transform] duration-150 hover:bg-signal-hover active:scale-[0.98] disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{isSubmitting ? "Creating" : "Create user"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
