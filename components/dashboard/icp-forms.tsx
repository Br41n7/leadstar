"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { readApiError } from "@/lib/api-client";
import { TrackedJobButton } from "@/components/dashboard/tracked-job-button";

type ProfileOption = { id: string; name: string };

export function IcpCreateForm({ profiles }: { profiles: ProfileOption[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    businessProfileId: profiles[0]?.id ?? "",
    status: "draft",
    criteria: '{"keywords":[],"firmographics":{"regions":[]},"job_titles":[],"seniority":null}',
  });

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let criteria: unknown;
      try {
        criteria = JSON.parse(form.criteria);
      } catch {
        throw new Error("Criteria must be valid JSON");
      }
      if (typeof criteria !== "object" || criteria === null || Array.isArray(criteria)) {
        throw new Error("Criteria must be a JSON object");
      }

      const response = await fetch("/api/icps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          description: form.description || undefined,
          businessProfileId: form.businessProfileId || null,
          status: form.status,
          criteria,
        }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      setForm((current) => ({ ...current, name: "", description: "" }));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the ICP");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-semibold">Create an ICP manually</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Criteria is stored as structured JSON and used to shape discovery filters.
      </p>
      <div className="mt-4 space-y-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">ICP name *</span>
          <input
            required
            minLength={2}
            value={form.name}
            onChange={(event) => setForm((s) => ({ ...s, name: event.target.value }))}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="Mid-market logistics teams"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Linked project</span>
          <select
            value={form.businessProfileId}
            onChange={(event) =>
              setForm((s) => ({ ...s, businessProfileId: event.target.value }))
            }
            className="h-10 w-full rounded-md border border-border bg-background px-3"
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
          <span className="mb-1 block font-medium">Description</span>
          <textarea
            rows={3}
            value={form.description}
            onChange={(event) =>
              setForm((s) => ({ ...s, description: event.target.value }))
            }
            className="w-full rounded-md border border-border bg-background px-3 py-2"
            placeholder="Who should be included, and why?"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Status</span>
          <select
            value={form.status}
            onChange={(event) => setForm((s) => ({ ...s, status: event.target.value }))}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
          >
            <option value="draft">draft</option>
            <option value="active">active</option>
            <option value="archived">archived</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Criteria JSON *</span>
          <textarea
            required
            rows={7}
            value={form.criteria}
            onChange={(event) => setForm((s) => ({ ...s, criteria: event.target.value }))}
            className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-xs"
          />
        </label>
      </div>
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      <button
        type="submit"
        disabled={busy}
        className="mt-4 inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {busy ? "Saving…" : "Create ICP"}
      </button>
    </form>
  );
}

export function GenerateIcpForm({ profiles }: { profiles: ProfileOption[] }) {
  const [profileId, setProfileId] = useState(profiles[0]?.id ?? "");

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-semibold">Generate from a project</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        The worker combines the project profile with completed research. No
        prospect facts are invented.
      </p>
      {profiles.length ? (
        <div className="mt-4 space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Project</span>
            <select
              value={profileId}
              onChange={(event) => setProfileId(event.target.value)}
              className="h-10 w-full rounded-md border border-border bg-background px-3"
            >
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.name}
                </option>
              ))}
            </select>
          </label>
          <TrackedJobButton
            endpoint="/api/icps/generate"
            body={{ businessProfileId: profileId }}
            label="Generate draft ICP"
            pendingLabel="Queueing…"
            disabled={!profileId}
          />
        </div>
      ) : (
        <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          Create a project first to generate an ICP.
        </p>
      )}
    </div>
  );
}
