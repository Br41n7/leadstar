"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { extractJobIds, readApiError } from "@/lib/api-client";
import { JobProgress } from "@/components/dashboard/job-progress";
import { cn } from "@/lib/utils";

type LeadOption = {
  id: string;
  fullName: string;
  companyName: string | null;
  businessEmail: string | null;
  verification: string;
  isDemo: boolean;
};

type CampaignOption = { id: string; name: string; status: string };

export type DraftView = {
  id: string;
  leadId: string;
  subject: string;
  body: string;
  status: string;
  purpose: string;
  tone: string | null;
  isDemo: boolean;
  provider: string | null;
  createdAt: string;
  approvedAt: string | null;
  leadName: string | null;
  companyName: string | null;
  businessEmail: string | null;
};

const TONES = ["professional", "friendly", "direct", "consultative"] as const;
const PURPOSES = ["intro", "follow_up"] as const;

function statusClass(status: string): string {
  if (status === "approved") return "bg-emerald-500/15 text-emerald-400";
  if (status === "rejected") return "bg-destructive/15 text-destructive";
  if (status === "archived") return "bg-muted text-muted-foreground";
  return "bg-amber-500/15 text-amber-400";
}

export function EmailStudio({
  leads,
  campaigns,
  drafts,
  canGenerate,
  canManage,
}: {
  leads: LeadOption[];
  campaigns: CampaignOption[];
  drafts: DraftView[];
  canGenerate: boolean;
  canManage: boolean;
}) {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <div className="space-y-4">
        {canGenerate ? (
          <GenerateForm leads={leads} campaigns={campaigns} />
        ) : (
          <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
            Your role can read drafts but not generate new ones.
          </p>
        )}
        <div className="rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">Safety defaults</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Drafts are never sent from this page.</li>
            <li>Draft approval only approves copy, not delivery.</li>
            <li>Campaigns need owner/admin approval plus a confirmed delivery run.</li>
            <li>Suppressed and unsubscribed addresses are blocked by the worker.</li>
          </ul>
        </div>
      </div>

      <div className="space-y-4">
        {drafts.length ? (
          drafts.map((draft) => (
            <DraftCard
              key={draft.id}
              draft={draft}
              canGenerate={canGenerate}
              canManage={canManage}
            />
          ))
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
            <p className="font-medium">No email drafts yet</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Generate a draft from a lead to review and edit the copy. Nothing is sent
              automatically.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function GenerateForm({
  leads,
  campaigns,
}: {
  leads: LeadOption[];
  campaigns: CampaignOption[];
}) {
  const router = useRouter();
  const [leadId, setLeadId] = useState(leads[0]?.id ?? "");
  const [campaignId, setCampaignId] = useState("");
  const [purpose, setPurpose] = useState<(typeof PURPOSES)[number]>("intro");
  const [tone, setTone] = useState<(typeof TONES)[number]>("professional");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobIds, setJobIds] = useState<string[]>([]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/emails/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId,
          purpose,
          tone,
          instructions: instructions.trim() || undefined,
          campaignId: campaignId || null,
        }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload: unknown = await response.json();
      setJobIds(extractJobIds(payload));
      setInstructions("");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not queue generation");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-semibold">Generate a draft</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Uses only stored lead and business-profile fields. Demo mode produces clearly
        labeled synthetic copy.
      </p>

      {leads.length ? (
        <div className="mt-4 space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Lead</span>
            <select
              value={leadId}
              onChange={(event) => setLeadId(event.target.value)}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            >
              {leads.map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.fullName}
                  {lead.companyName ? ` · ${lead.companyName}` : ""}
                  {lead.isDemo ? " (demo)" : ""}
                </option>
              ))}
            </select>
            {leadId ? (
              <span className="mt-1 block text-xs text-muted-foreground">
                {leads.find((lead) => lead.id === leadId)?.businessEmail || "No email on file"}
                {" · "}
                {leads.find((lead) => lead.id === leadId)?.verification || "unknown"}
              </span>
            ) : null}
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Purpose</span>
              <select
                value={purpose}
                onChange={(event) =>
                  setPurpose(event.target.value as (typeof PURPOSES)[number])
                }
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              >
                {PURPOSES.map((value) => (
                  <option key={value} value={value}>
                    {value.replace("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Tone</span>
              <select
                value={tone}
                onChange={(event) => setTone(event.target.value as (typeof TONES)[number])}
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              >
                {TONES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {campaigns.length ? (
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Link to campaign (optional)</span>
              <select
                value={campaignId}
                onChange={(event) => setCampaignId(event.target.value)}
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              >
                <option value="">No campaign</option>
                {campaigns.map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>
                    {campaign.name} ({campaign.status})
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="block text-sm">
            <span className="mb-1 block font-medium">Instructions (optional)</span>
            <textarea
              rows={3}
              maxLength={2000}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
              placeholder="Focus on the verified logistics workflow, keep it under 120 words."
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
          </label>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          <button
            type="submit"
            disabled={busy || !leadId}
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
          >
            {busy ? "Queueing…" : "Generate draft"}
          </button>
          <JobProgress jobIds={jobIds} />
        </div>
      ) : (
        <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          Add or discover a lead before generating outreach.
        </p>
      )}
    </form>
  );
}

function DraftCard({
  draft,
  canGenerate,
  canManage,
}: {
  draft: DraftView;
  canGenerate: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [jobIds, setJobIds] = useState<string[]>([]);

  async function request(url: string, method: string, payload?: unknown) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(url, {
        method,
        headers: payload ? { "Content-Type": "application/json" } : undefined,
        body: payload ? JSON.stringify(payload) : undefined,
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const result: unknown = await response.json().catch(() => ({}));
      router.refresh();
      return { response, result };
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Request failed");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function save(extra?: Record<string, unknown>) {
    const outcome = await request(`/api/emails/${draft.id}`, "PATCH", {
      subject,
      body,
      ...extra,
    });
    if (outcome) {
      setEditing(false);
      setNotice("Saved");
    }
  }

  async function rewrite() {
    const instructions = window.prompt(
      "Optional rewrite instructions (leave blank to keep the current context):",
      "",
    );
    if (instructions === null) return;
    const outcome = await request(`/api/emails/${draft.id}/rewrite`, "POST", {
      tone: draft.tone ?? "professional",
      instructions: instructions.trim() || undefined,
    });
    if (outcome) {
      const payload: unknown = outcome.result;
      setJobIds(extractJobIds(payload));
      setNotice("Rewrite queued");
    }
  }

  async function saveTemplate() {
    const name = window.prompt("Template name:", `${draft.subject.slice(0, 60)}`);
    if (!name) return;
    const outcome = await request(`/api/emails/${draft.id}/template`, "POST", {
      name,
    });
    if (outcome) setNotice("Saved as template");
  }

  async function remove() {
    if (!window.confirm("Delete this draft? This cannot be undone.")) return;
    await request(`/api/emails/${draft.id}`, "DELETE");
  }

  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("rounded px-1.5 py-0.5 text-[10px] uppercase", statusClass(draft.status))}>
              {draft.status}
            </span>
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
              {draft.purpose.replace("_", " ")}
            </span>
            {draft.tone ? (
              <span className="text-[10px] uppercase text-muted-foreground">{draft.tone}</span>
            ) : null}
            {draft.isDemo ? (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] uppercase text-amber-400">
                synthetic demo
              </span>
            ) : null}
          </div>
          <p className="mt-2 text-sm font-medium">
            {draft.leadName || "Unknown lead"}
            {draft.companyName ? ` · ${draft.companyName}` : ""}
          </p>
          <p className="text-xs text-muted-foreground">
            {draft.businessEmail || "No email on file"} · {draft.provider || "unknown provider"} ·{" "}
            {new Date(draft.createdAt).toLocaleString()}
          </p>
        </div>
        {draft.approvedAt ? (
          <span className="text-xs text-muted-foreground">
            Copy approved {new Date(draft.approvedAt).toLocaleDateString()}
          </span>
        ) : null}
      </div>

      <div className="mt-4 space-y-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Subject</span>
          {editing ? (
            <input
              value={subject}
              maxLength={200}
              onChange={(event) => setSubject(event.target.value)}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            />
          ) : (
            <p className="rounded-md bg-muted/50 px-3 py-2 text-sm">{draft.subject}</p>
          )}
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Body</span>
          {editing ? (
            <textarea
              rows={12}
              value={body}
              maxLength={20_000}
              onChange={(event) => setBody(event.target.value)}
              className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-xs"
            />
          ) : (
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-muted/50 px-3 py-2 font-sans text-sm">
              {draft.body}
            </pre>
          )}
        </label>
      </div>

      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      {notice ? <p className="mt-3 text-sm text-emerald-400">{notice}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {canManage && draft.status !== "archived" ? (
          editing ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => save()}
                className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-60"
              >
                Save changes
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setSubject(draft.subject);
                  setBody(draft.body);
                  setEditing(false);
                }}
                className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium disabled:opacity-60"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditing(true)}
              className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium disabled:opacity-60"
            >
              Edit
            </button>
          )
        ) : null}

        {canManage && draft.status !== "approved" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => save({ status: "approved" })}
            className="inline-flex h-8 items-center rounded-md bg-emerald-600 px-3 text-xs font-medium text-white disabled:opacity-60"
          >
            Approve copy
          </button>
        ) : null}
        {canManage && draft.status !== "rejected" && draft.status !== "archived" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => save({ status: "rejected" })}
            className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium disabled:opacity-60"
          >
            Reject
          </button>
        ) : null}
        {canGenerate ? (
          <button
            type="button"
            disabled={busy}
            onClick={rewrite}
            className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium disabled:opacity-60"
          >
            Rewrite
          </button>
        ) : null}
        {canManage ? (
          <button
            type="button"
            disabled={busy}
            onClick={saveTemplate}
            className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium disabled:opacity-60"
          >
            Save as template
          </button>
        ) : null}
        {canManage && ["draft", "rejected"].includes(draft.status) ? (
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className="inline-flex h-8 items-center rounded-md border border-destructive/40 px-3 text-xs font-medium text-destructive disabled:opacity-60"
          >
            Delete
          </button>
        ) : null}
      </div>
      <JobProgress jobIds={jobIds} />
    </article>
  );
}
