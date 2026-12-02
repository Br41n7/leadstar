"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Member = {
  id: string;
  user_id: string;
  role: string;
  status: string;
  email: string | null;
  full_name: string | null;
};

type Invitation = {
  id: string;
  email: string;
  role: string;
  expires_at: string;
  accepted_at: string | null;
};

export function SettingsForms({
  orgId,
  currentUserId,
  members,
  invitations,
  canManage,
}: {
  orgId: string;
  currentUserId: string;
  members: Member[];
  invitations: Invitation[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "manager" | "member">("member");
  const [error, setError] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function invite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInviteUrl(null);
    setBusy(true);
    const response = await fetch(`/api/organizations/${orgId}/invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error?.message || "Could not create invitation");
    } else {
      setInviteUrl(payload.inviteUrl);
      setEmail("");
      router.refresh();
    }
    setBusy(false);
  }

  async function changeRole(userId: string, nextRole: string) {
    setBusy(true);
    const response = await fetch(`/api/organizations/${orgId}/members`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, role: nextRole }),
    });
    if (!response.ok) {
      const payload = await response.json();
      setError(payload.error?.message || "Could not update role");
    }
    router.refresh();
    setBusy(false);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-border bg-card p-6">
        <h2 className="font-semibold">Team members</h2>
        <div className="mt-4 space-y-3">
          {members.map((member) => {
            const editable =
              canManage &&
              member.role !== "owner" &&
              member.user_id !== currentUserId;
            return (
              <div
                key={member.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {member.full_name || member.email || member.user_id}
                    {member.user_id === currentUserId ? (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">you</span>
                    ) : null}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {member.email || member.status}
                  </p>
                </div>
                {editable ? (
                  <select
                    value={member.role}
                    disabled={busy}
                    onChange={(event) => changeRole(member.user_id, event.target.value)}
                    className="h-8 rounded-md border border-border bg-background px-2 text-sm"
                  >
                    <option value="admin">admin</option>
                    <option value="manager">manager</option>
                    <option value="member">member</option>
                  </select>
                ) : (
                  <span className="text-sm text-muted-foreground">{member.role}</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-6">
        <h2 className="font-semibold">Invitations</h2>
        {canManage ? (
          <form onSubmit={invite} className="mt-4 space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="teammate@company.com"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as typeof role)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="admin">Administrator</option>
              <option value="manager">Manager</option>
              <option value="member">Member</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
            >
              Create invitation
            </button>
          </form>
        ) : null}
        {error ? (
          <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>
        ) : null}
        {inviteUrl ? (
          <div className="mt-3 rounded-md bg-muted p-3 text-xs">
            <p className="font-medium">Invitation link (email delivery is added with the email provider):</p>
            <code className="mt-1 block break-all">{inviteUrl}</code>
          </div>
        ) : null}
        <div className="mt-5 space-y-2">
          {invitations.map((item) => (
            <div key={item.id} className="flex items-center justify-between text-sm">
              <span>{item.email}</span>
              <span className="text-xs text-muted-foreground">
                {item.accepted_at ? "accepted" : `expires ${new Date(item.expires_at).toLocaleDateString()}`}
              </span>
            </div>
          ))}
          {!invitations.length ? (
            <p className="text-sm text-muted-foreground">No invitations yet.</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
