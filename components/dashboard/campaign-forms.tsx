"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { readApiError } from "@/lib/api-client";

type ProfileOption = { id: string; name: string };
type IcpOption = { id: string; name: string; businessProfileId: string | null };

export function CampaignCreateForm({
  profiles,
  icps,
}: {
  profiles: ProfileOption[];
  icps: IcpOption[];
}) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    businessProfileId: profiles[0]?.id ?? "",
    icpProfileId: "",
    dailySendLimit: 50,
    sendingWindowStart: "09:00",
    sendingWindowEnd: "17:00",
    timezone: "UTC",
    requiresVerifiedEmail: true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          businessProfileId: form.businessProfileId || null,
          icpProfileId: form.icpProfileId || null,
          dailySendLimit: Number(form.dailySendLimit),
          sendingWindowStart: form.sendingWindowStart,
          sendingWindowEnd: form.sendingWindowEnd,
          timezone: form.timezone,
          requiresVerifiedEmail: form.requiresVerifiedEmail,
        }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload = (await response.json()) as { campaign?: { id?: string } };
      setCreatedId(payload.campaign?.id ?? null);
      setForm((current) => ({ ...current, name: "" }));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create campaign");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-semibold">Create a campaign</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        New campaigns start as drafts. Adding steps and leads never sends email.
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label className="block text-sm md:col-span-2">
          <span className="mb-1 block font-medium">Campaign name *</span>
          <input
            required
            minLength={2}
            maxLength={120}
            value={form.name}
            onChange={(event) => setForm((s) => ({ ...s, name: event.target.value }))}
            placeholder="Logistics decision-makers — Q1 intro"
            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium">Business profile</span>
          <select
            value={form.businessProfileId}
            onChange={(event) =>
              setForm((s) => ({ ...s, businessProfileId: event.target.value }))
            }
            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
          >
            <option value="">No project</option>
            {profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium">ICP</span>
          <select
            value={form.icpProfileId}
            onChange={(event) =>
              setForm((s) => ({ ...s, icpProfileId: event.target.value }))
            }
            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
          >
            <option value="">No ICP</option>
            {icps
              .filter(
                (icp) =>
                  !form.businessProfileId ||
                  !icp.businessProfileId ||
                  icp.businessProfileId === form.businessProfileId,
              )
              .map((icp) => (
                <option key={icp.id} value={icp.id}>
                  {icp.name}
                </option>
              ))}
          </select>
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium">Daily send limit</span>
          <input
            type="number"
            min={1}
            max={5000}
            value={form.dailySendLimit}
            onChange={(event) =>
              setForm((s) => ({ ...s, dailySendLimit: Number(event.target.value) }))
            }
            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium">Timezone</span>
          <input
            value={form.timezone}
            onChange={(event) => setForm((s) => ({ ...s, timezone: event.target.value }))}
            placeholder="Africa/Lagos"
            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Window start</span>
            <input
              type="time"
              value={form.sendingWindowStart}
              onChange={(event) =>
                setForm((s) => ({ ...s, sendingWindowStart: event.target.value }))
              }
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Window end</span>
            <input
              type="time"
              value={form.sendingWindowEnd}
              onChange={(event) =>
                setForm((s) => ({ ...s, sendingWindowEnd: event.target.value }))
              }
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm md:col-span-2">
          <input
            type="checkbox"
            checked={form.requiresVerifiedEmail}
            onChange={(event) =>
              setForm((s) => ({ ...s, requiresVerifiedEmail: event.target.checked }))
            }
            className="h-4 w-4 rounded border-border"
          />
          Require a verified business email before delivery (recommended)
        </label>
      </div>

      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      {createdId ? (
        <p className="mt-3 text-sm text-emerald-400">
          Campaign created.{" "}
          <a href={`/dashboard/campaigns/${createdId}`} className="underline">
            Open it to add steps and leads.
          </a>
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="mt-4 inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {busy ? "Creating…" : "Create campaign"}
      </button>
    </form>
  );
}
