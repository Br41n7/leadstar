"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { extractJobIds, readApiError } from "@/lib/api-client";
import { JobProgress } from "@/components/dashboard/job-progress";

type Option = { id: string; name: string };

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function optionalNumber(value: string): number | undefined {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function LeadDiscoveryForm({
  profiles,
  icps,
}: {
  profiles: Option[];
  icps: Option[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobIds, setJobIds] = useState<string[]>([]);
  const [form, setForm] = useState({
    businessProfileId: "",
    icpProfileId: "",
    listName: "",
    keywords: "",
    industries: "",
    countries: "",
    city: "",
    employeeMin: "",
    employeeMax: "",
    jobTitles: "",
    seniority: "",
    limit: "25",
  });

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/leads/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessProfileId: form.businessProfileId || null,
          icpProfileId: form.icpProfileId || null,
          listName: form.listName || undefined,
          keywords: splitList(form.keywords),
          industries: splitList(form.industries),
          countries: splitList(form.countries),
          city: form.city || undefined,
          employeeMin: optionalNumber(form.employeeMin),
          employeeMax: optionalNumber(form.employeeMax),
          jobTitles: splitList(form.jobTitles),
          seniority: form.seniority || undefined,
          limit: optionalNumber(form.limit) ?? 25,
        }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload: unknown = await response.json();
      setJobIds(extractJobIds(payload));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start discovery");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-card p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Project</span>
          <select
            value={form.businessProfileId}
            onChange={(event) => update("businessProfileId", event.target.value)}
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
        <label className="text-sm">
          <span className="mb-1 block font-medium">ICP</span>
          <select
            value={form.icpProfileId}
            onChange={(event) => update("icpProfileId", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
          >
            <option value="">No ICP</option>
            {icps.map((icp) => (
              <option key={icp.id} value={icp.id}>
                {icp.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Lead list name</span>
          <input
            value={form.listName}
            onChange={(event) => update("listName", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="Q3 logistics prospects"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Max leads</span>
          <input
            type="number"
            min={1}
            max={100}
            value={form.limit}
            onChange={(event) => update("limit", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Keywords</span>
          <input
            value={form.keywords}
            onChange={(event) => update("keywords", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="freight, logistics"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Industries</span>
          <input
            value={form.industries}
            onChange={(event) => update("industries", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="Logistics, Manufacturing"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Countries</span>
          <input
            value={form.countries}
            onChange={(event) => update("countries", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="United States, Canada"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">City</span>
          <input
            value={form.city}
            onChange={(event) => update("city", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="Chicago"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Employee minimum</span>
          <input
            type="number"
            min={0}
            value={form.employeeMin}
            onChange={(event) => update("employeeMin", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Employee maximum</span>
          <input
            type="number"
            min={0}
            value={form.employeeMax}
            onChange={(event) => update("employeeMax", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Job titles</span>
          <input
            value={form.jobTitles}
            onChange={(event) => update("jobTitles", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="Operations Director, VP Supply Chain"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Seniority</span>
          <input
            value={form.seniority}
            onChange={(event) => update("seniority", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="director"
          />
        </label>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Demo mode returns synthetic <code>.example</code> records only. Demo
        companies use the fictional locations Neverland and Nowhere, so a
        project whose target regions are real may match nothing. Add a keyword
        such as <code>logistics</code>, or leave the project/ICP unselected.
        Real prospect providers require their own keys and stay disabled
        otherwise.
      </p>
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      <button
        type="submit"
        disabled={busy}
        className="mt-4 inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {busy ? "Queueing…" : "Start discovery"}
      </button>
      <JobProgress jobIds={jobIds} />
    </form>
  );
}
