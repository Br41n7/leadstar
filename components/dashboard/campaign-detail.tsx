"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { extractJobIds, readApiError } from "@/lib/api-client";
import { JobProgress } from "@/components/dashboard/job-progress";
import { cn } from "@/lib/utils";

type CampaignView = {
  id: string;
  name: string;
  status: string;
  dailySendLimit: number;
  sendingWindowStart: string;
  sendingWindowEnd: string;
  timezone: string;
  requiresVerifiedEmail: boolean;
  approvedAt: string | null;
  reviewNotes: string | null;
};

type SequenceView = {
  id: string;
  dayOffset: number;
  subject: string | null;
  body: string | null;
  templateId: string | null;
  isEnabled: boolean;
};

type TemplateView = {
  id: string;
  name: string;
  subject: string;
  body: string;
};

type EnrolledView = {
  id: string;
  leadId: string;
  status: string;
  fullName: string;
  businessEmail: string | null;
  verification: string;
  isDemo: boolean;
};

type LeadView = {
  id: string;
  fullName: string;
  companyName: string | null;
  businessEmail: string | null;
  verification: string;
  isDemo: boolean;
};

type EmailView = {
  id: string;
  subject: string;
  status: string;
  scheduledAt: string | null;
  sentAt: string | null;
  error: string | null;
  isDemo: boolean;
  provider: string | null;
};

const EDITABLE = ["draft", "review"];

export function CampaignDetail({
  campaign,
  sequences,
  templates,
  enrolled,
  availableLeads,
  emails,
  canManage,
  canApprove,
}: {
  campaign: CampaignView;
  sequences: SequenceView[];
  templates: TemplateView[];
  enrolled: EnrolledView[];
  availableLeads: LeadView[];
  emails: EmailView[];
  canManage: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [jobIds, setJobIds] = useState<string[]>([]);
  const [reviewNotes, setReviewNotes] = useState(campaign.reviewNotes ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const editable = EDITABLE.includes(campaign.status);

  const enabledSequences = sequences.filter((step) => step.isEnabled).length;
  const blockers: string[] = [];
  if (!editable) blockers.push("Only draft or review campaigns can be approved.");
  if (!enabledSequences) blockers.push("Add at least one enabled sequence step.");
  if (!enrolled.length) blockers.push("Enroll at least one lead.");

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
      return result;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Request failed");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    const result = await request(`/api/campaigns/${campaign.id}/approve`, "POST", {
      reviewNotes: reviewNotes.trim() || undefined,
    });
    if (result) setNotice("Campaign approved by a human reviewer.");
  }

  async function schedule() {
    const result = await request(`/api/campaigns/${campaign.id}/schedule`, "POST", {});
    if (result) {
      setJobIds(extractJobIds(result));
      setNotice("Scheduling queued. This builds email rows only; it does not send.");
    }
  }

  async function runDelivery() {
    if (!confirmed) {
      setError("Check the confirmation box to authorize this delivery run.");
      return;
    }
    const result = await request(`/api/campaigns/${campaign.id}/send`, "POST", {
      confirm: true,
    });
    if (result) {
      setJobIds(extractJobIds(result));
      setConfirmed(false);
      setNotice("Delivery run queued. The worker re-checks approval and suppression.");
    }
  }

  async function setStatus(status: string) {
    const result = await request(`/api/campaigns/${campaign.id}`, "PATCH", { status });
    if (result) setNotice(`Campaign status set to ${status}.`);
  }

  async function removeSequence(sequenceId: string) {
    if (!window.confirm("Remove this sequence step?")) return;
    await request(`/api/campaigns/${campaign.id}/sequences/${sequenceId}`, "DELETE");
  }

  async function toggleSequence(sequence: SequenceView) {
    await request(`/api/campaigns/${campaign.id}/sequences/${sequence.id}`, "PATCH", {
      isEnabled: !sequence.isEnabled,
    });
  }

  async function enroll() {
    if (!selected.length) {
      setError("Select at least one lead to enroll.");
      return;
    }
    const result = await request(`/api/campaigns/${campaign.id}/leads`, "POST", {
      leadIds: selected,
    });
    if (result) {
      setSelected([]);
      setNotice("Leads enrolled.");
    }
  }

  async function removeLead(leadId: string) {
    await request(`/api/campaigns/${campaign.id}/leads`, "DELETE", { leadIds: [leadId] });
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={campaign.status} />
            {campaign.approvedAt ? (
              <span className="text-xs text-muted-foreground">
                Approved {new Date(campaign.approvedAt).toLocaleString()}
              </span>
            ) : (
              <span className="text-xs text-amber-400">Awaiting human approval</span>
            )}
          </div>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase text-muted-foreground">Sending window</dt>
              <dd>
                {campaign.sendingWindowStart}–{campaign.sendingWindowEnd} · {campaign.timezone}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-muted-foreground">Daily limit</dt>
              <dd>{campaign.dailySendLimit} emails</dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-muted-foreground">Verification</dt>
              <dd>
                {campaign.requiresVerifiedEmail
                  ? "Verified business emails required"
                  : "Unverified addresses allowed"}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-muted-foreground">Queue contents</dt>
              <dd>
                {enabledSequences} enabled step{enabledSequences === 1 ? "" : "s"} ·{" "}
                {enrolled.length} lead{enrolled.length === 1 ? "" : "s"}
              </dd>
            </div>
          </dl>
          {campaign.reviewNotes ? (
            <p className="mt-4 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
              Reviewer notes: {campaign.reviewNotes}
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">Approval & delivery</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Approval authorizes copy and scheduling. Delivery still requires a separate
            confirmed run by an owner or admin.
          </p>

          <div className="mt-4 space-y-3">
            {canApprove && editable ? (
              <>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">Reviewer notes</span>
                  <textarea
                    rows={2}
                    maxLength={4000}
                    value={reviewNotes}
                    onChange={(event) => setReviewNotes(event.target.value)}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                    placeholder="Optional approval note"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={approve}
                  className="inline-flex h-9 w-full items-center justify-center rounded-md bg-emerald-600 px-3 text-sm font-medium text-white disabled:opacity-60"
                >
                  Approve campaign
                </button>
                {blockers.length ? (
                  <ul className="list-disc space-y-1 pl-4 text-xs text-amber-400">
                    {blockers.map((blocker) => (
                      <li key={blocker}>{blocker}</li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}

            {canManage && campaign.status === "approved" ? (
              <button
                type="button"
                disabled={busy}
                onClick={schedule}
                className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-60"
              >
                Build schedule
              </button>
            ) : null}

            {canApprove && ["scheduled", "active"].includes(campaign.status) ? (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
                <p className="text-xs text-amber-300">
                  This runs the worker against due emails now. It is not automatic.
                </p>
                <label className="mt-2 flex items-start gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  I authorize this delivery run for this campaign.
                </label>
                <button
                  type="button"
                  disabled={busy || !confirmed}
                  onClick={runDelivery}
                  className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-md bg-amber-600 px-3 text-sm font-medium text-white disabled:opacity-60"
                >
                  Run delivery now
                </button>
              </div>
            ) : null}

            {canManage && ["scheduled", "active", "paused"].includes(campaign.status) ? (
              <div className="flex flex-wrap gap-2">
                {campaign.status !== "paused" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setStatus("paused")}
                    className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium disabled:opacity-60"
                  >
                    Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setStatus("active")}
                    className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium disabled:opacity-60"
                  >
                    Resume
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {error ? <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p> : null}
      {notice ? <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-400">{notice}</p> : null}
      <JobProgress jobIds={jobIds} />

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-4">
          {canManage && editable ? (
            <SequenceForm
              campaignId={campaign.id}
              templates={templates}
              nextOffset={
                sequences.length
                  ? Math.max(...sequences.map((step) => step.dayOffset)) + 7
                  : 0
              }
              onDone={() => router.refresh()}
            />
          ) : null}

          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Sequence steps</h2>
            {sequences.length ? (
              <div className="mt-3 space-y-3">
                {sequences.map((sequence) => {
                  const template = templates.find((item) => item.id === sequence.templateId);
                  return (
                    <div key={sequence.id} className="rounded-lg border border-border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium">
                          Day {sequence.dayOffset}
                          {template ? ` · template: ${template.name}` : ""}
                        </p>
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-[10px] uppercase",
                            sequence.isEnabled
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {sequence.isEnabled ? "enabled" : "disabled"}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {sequence.subject || template?.subject || "No subject"}
                      </p>
                      {canManage && editable ? (
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => toggleSequence(sequence)}
                            className="inline-flex h-7 items-center rounded border border-border px-2 text-[11px] disabled:opacity-60"
                          >
                            {sequence.isEnabled ? "Disable" : "Enable"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => removeSequence(sequence.id)}
                            className="inline-flex h-7 items-center rounded border border-destructive/40 px-2 text-[11px] text-destructive disabled:opacity-60"
                          >
                            Remove
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">No sequence steps yet.</p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">Enrolled leads</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {enrolled.length} lead{enrolled.length === 1 ? "" : "s"} enrolled.
          </p>

          <div className="mt-3 space-y-2">
            {enrolled.length ? (
              enrolled.map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {row.fullName}
                      {row.isDemo ? " (demo)" : ""}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {row.businessEmail || "No email"} · {row.verification} · {row.status}
                    </p>
                  </div>
                  {canManage && editable ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => removeLead(row.leadId)}
                      className="text-xs text-destructive disabled:opacity-60"
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">No leads enrolled yet.</p>
            )}
          </div>

          {canManage && editable && availableLeads.length ? (
            <div className="mt-4 border-t border-border pt-4">
              <p className="text-sm font-medium">Enroll leads</p>
              <div className="mt-2 max-h-64 space-y-1 overflow-auto rounded-lg border border-border p-2">
                {availableLeads.map((lead) => (
                  <label key={lead.id} className="flex items-start gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={selected.includes(lead.id)}
                      onChange={(event) =>
                        setSelected((current) =>
                          event.target.checked
                            ? [...current, lead.id]
                            : current.filter((id) => id !== lead.id),
                        )
                      }
                      className="mt-0.5 h-3.5 w-3.5"
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {lead.fullName}
                        {lead.isDemo ? " (demo)" : ""}
                      </span>
                      <span className="block truncate text-muted-foreground">
                        {lead.companyName || "No company"} · {lead.businessEmail || "No email"} ·{" "}
                        {lead.verification}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
              <button
                type="button"
                disabled={busy || !selected.length}
                onClick={enroll}
                className="mt-2 inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-60"
              >
                Enroll selected
              </button>
            </div>
          ) : null}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Delivery queue</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Built after approval. Rows are re-checked for suppression, opt-out, verification
          and the sending window immediately before delivery.
        </p>
        {emails.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-border text-left text-muted-foreground">
                <tr>
                  <th className="px-2 py-2 font-medium">Subject</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-2 py-2 font-medium">Scheduled</th>
                  <th className="px-2 py-2 font-medium">Sent</th>
                  <th className="px-2 py-2 font-medium">Provider</th>
                  <th className="px-2 py-2 font-medium">Error</th>
                </tr>
              </thead>
              <tbody>
                {emails.map((email) => (
                  <tr key={email.id} className="border-b border-border last:border-0">
                    <td className="max-w-[18rem] truncate px-2 py-2">{email.subject}</td>
                    <td className="px-2 py-2">
                      {email.status}
                      {email.isDemo ? " · demo" : ""}
                    </td>
                    <td className="px-2 py-2 text-muted-foreground">
                      {email.scheduledAt ? new Date(email.scheduledAt).toLocaleString() : "—"}
                    </td>
                    <td className="px-2 py-2 text-muted-foreground">
                      {email.sentAt ? new Date(email.sentAt).toLocaleString() : "—"}
                    </td>
                    <td className="px-2 py-2 text-muted-foreground">{email.provider || "—"}</td>
                    <td className="max-w-[16rem] truncate px-2 py-2 text-destructive">
                      {email.error || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            Nothing scheduled yet. Approve the campaign, then build the schedule.
          </p>
        )}
      </section>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "approved"
      ? "bg-emerald-500/15 text-emerald-400"
      : status === "scheduled" || status === "active"
        ? "bg-sky-500/15 text-sky-400"
        : status === "paused" || status === "review"
          ? "bg-amber-500/15 text-amber-400"
          : status === "failed"
            ? "bg-destructive/15 text-destructive"
            : "bg-muted text-muted-foreground";
  return <span className={cn("rounded px-2 py-0.5 text-[11px] uppercase", tone)}>{status}</span>;
}

function SequenceForm({
  campaignId,
  templates,
  nextOffset,
  onDone,
}: {
  campaignId: string;
  templates: TemplateView[];
  nextOffset: number;
  onDone: () => void;
}) {
  const [dayOffset, setDayOffset] = useState(nextOffset);
  const [templateId, setTemplateId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [isEnabled, setIsEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/campaigns/${campaignId}/sequences`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dayOffset: Number(dayOffset),
          templateId: templateId || null,
          subject: templateId ? undefined : subject,
          body: templateId ? undefined : body,
          isEnabled,
        }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      setTemplateId("");
      setSubject("");
      setBody("");
      setDayOffset(Number(dayOffset) + 7);
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add step");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-semibold">Add a sequence step</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Use a saved template or write this step inline. Variables like{" "}
        <code>{"{{first_name}}"}</code> are filled from the lead at schedule time.
      </p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Day offset</span>
          <input
            type="number"
            min={0}
            max={365}
            value={dayOffset}
            onChange={(event) => setDayOffset(Number(event.target.value))}
            className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Template</span>
          <select
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
            className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
          >
            <option value="">Write inline</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!templateId ? (
        <div className="mt-3 space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Subject</span>
            <input
              required
              maxLength={200}
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Body</span>
            <textarea
              required
              rows={5}
              maxLength={20_000}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
          </label>
        </div>
      ) : null}

      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={(event) => setIsEnabled(event.target.checked)}
          className="h-4 w-4"
        />
        Enabled for scheduling
      </label>

      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}

      <button
        type="submit"
        disabled={busy}
        className="mt-3 inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {busy ? "Adding…" : "Add step"}
      </button>
    </form>
  );
}
