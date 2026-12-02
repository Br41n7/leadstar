"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { readApiError } from "@/lib/api-client";

type Entry = {
  id: string;
  email: string | null;
  domain: string | null;
  reason: string;
  createdAt: string;
};

type UnsubscribeRecord = {
  id: string;
  email: string;
  reason: string;
  createdAt: string;
};

const REASONS = ["manual", "unsubscribe", "bounce", "complaint", "legal"] as const;

export function SuppressionManager({
  entries,
  unsubscribes,
  canManage,
}: {
  entries: Entry[];
  unsubscribes: UnsubscribeRecord[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<"email" | "domain">("email");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState<(typeof REASONS)[number]>("manual");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/suppressions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          [target]: value.trim(),
          reason,
        }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      setValue("");
      setNotice("Suppression added. The worker will block matching recipients.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add suppression");
    } finally {
      setBusy(false);
    }
  }

  async function remove(entry: Entry) {
    const label = entry.email ?? entry.domain ?? "this entry";
    if (!window.confirm(`Remove the suppression for ${label}?`)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/suppressions/${entry.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload = (await response.json()) as { note?: string | null };
      setNotice(payload.note ?? "Suppression removed.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove suppression");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {canManage ? (
        <form onSubmit={add} className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">Add a suppression</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Suppress a single address or an entire domain. Matching is checked again
            immediately before every delivery attempt.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Type</span>
              <select
                value={target}
                onChange={(event) => setTarget(event.target.value as "email" | "domain")}
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              >
                <option value="email">Email address</option>
                <option value="domain">Domain</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Reason</span>
              <select
                value={reason}
                onChange={(event) =>
                  setReason(event.target.value as (typeof REASONS)[number])
                }
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              >
                {REASONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block font-medium">
                {target === "email" ? "Email address" : "Domain"}
              </span>
              <input
                required
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder={target === "email" ? "person@example.com" : "example.com"}
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              />
            </label>
          </div>

          {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
          {notice ? <p className="mt-3 text-sm text-emerald-400">{notice}</p> : null}

          <button
            type="submit"
            disabled={busy || !value.trim()}
            className="mt-4 inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
          >
            {busy ? "Saving…" : "Add suppression"}
          </button>
        </form>
      ) : (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Your role can view suppressions but not change them.
        </p>
      )}

      <section className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-border text-left text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Address / domain</th>
              <th className="px-4 py-3 font-medium">Reason</th>
              <th className="px-4 py-3 font-medium">Added</th>
              <th className="px-4 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {entries.length ? (
              entries.map((entry) => (
                <tr key={entry.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-mono text-xs">
                    {entry.email ?? entry.domain}
                    {entry.domain ? (
                      <span className="ml-1 text-muted-foreground">(domain)</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">{entry.reason}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(entry.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canManage ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => remove(entry)}
                        className="text-xs text-destructive disabled:opacity-60"
                      >
                        Remove
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                  No suppressions yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Unsubscribe log</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Append-only record of recipients who used an unsubscribe link. These contacts
          remain opted out even if their suppression row is removed.
        </p>
        {unsubscribes.length ? (
          <ul className="mt-3 space-y-2">
            {unsubscribes.map((record) => (
              <li
                key={record.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs"
              >
                <span className="font-mono">{record.email}</span>
                <span className="text-muted-foreground">
                  {record.reason} · {new Date(record.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No unsubscribe requests yet.</p>
        )}
      </section>
    </div>
  );
}
