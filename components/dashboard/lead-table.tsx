"use client";

import { useState } from "react";
import { extractJobIds, readApiError } from "@/lib/api-client";
import { JobProgress } from "@/components/dashboard/job-progress";

type Lead = {
  id: string;
  full_name: string;
  job_title: string | null;
  business_email: string | null;
  fit_score: number;
  email_verification_status: string;
  status: string;
  is_demo: boolean;
};

export function LeadTable({ leads }: { leads: Lead[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"enrich" | "verify" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [jobIds, setJobIds] = useState<string[]>([]);

  const allSelected = leads.length > 0 && selected.size === leads.length;
  const selectedIds = [...selected];

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(leads.map((lead) => lead.id)));
  }

  async function run(action: "enrich" | "verify") {
    if (!selectedIds.length) return;
    setBusy(action);
    setError(null);
    try {
      const response = await fetch(`/api/leads/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadIds: selectedIds }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload: unknown = await response.json();
      setJobIds(extractJobIds(payload));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not queue the action");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted-foreground">
          {selected.size ? `${selected.size} selected` : "Select leads to enrich or verify"}
        </p>
        <button
          type="button"
          onClick={() => run("enrich")}
          disabled={!selected.size || busy !== null}
          className="inline-flex h-9 items-center rounded-md border border-border bg-card px-3 text-sm font-medium disabled:opacity-60"
        >
          {busy === "enrich" ? "Queueing…" : "Enrich email"}
        </button>
        <button
          type="button"
          onClick={() => run("verify")}
          disabled={!selected.size || busy !== null}
          className="inline-flex h-9 items-center rounded-md border border-border bg-card px-3 text-sm font-medium disabled:opacity-60"
        >
          {busy === "verify" ? "Queueing…" : "Verify email"}
        </button>
      </div>
      {error ? <p className="mb-3 text-sm text-destructive">{error}</p> : null}
      <JobProgress jobIds={jobIds} />
      <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-border text-left text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  aria-label="Select all leads"
                  className="size-4 rounded border-border"
                />
              </th>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Fit</th>
              <th className="px-4 py-3 font-medium">Email status</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => (
              <tr key={lead.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={selected.has(lead.id)}
                    onChange={() => toggle(lead.id)}
                    aria-label={`Select ${lead.full_name}`}
                    className="size-4 rounded border-border"
                  />
                </td>
                <td className="px-4 py-3 font-medium">
                  {lead.full_name}
                  {lead.is_demo ? (
                    <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                      demo
                    </span>
                  ) : null}
                  <p className="mt-0.5 text-xs font-normal text-muted-foreground">
                    {lead.business_email || "No email yet"}
                  </p>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {lead.job_title || "—"}
                </td>
                <td className="px-4 py-3">{lead.fit_score}</td>
                <td className="px-4 py-3">{lead.email_verification_status}</td>
                <td className="px-4 py-3">{lead.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
