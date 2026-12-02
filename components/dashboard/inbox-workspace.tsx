"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { readApiError } from "@/lib/api-client";

const CLASSIFICATIONS = [
  "interested",
  "not_interested",
  "meeting_requested",
  "needs_more_information",
  "follow_up_later",
  "out_of_office",
  "unsubscribe",
  "other",
] as const;

type Conversation = {
  id: string;
  subject: string | null;
  status: string;
  lastMessageAt: string;
  leadName: string;
  companyName: string | null;
  email: string | null;
  isDemo: boolean;
};

type Message = {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  classification: string | null;
  confidence: number | null;
  source: string | null;
  createdAt: string;
  provider: string | null;
  isDemo: boolean;
};

type ReplyDraft = {
  id: string;
  subject: string;
  body: string;
  status: string;
  isDemo: boolean;
  provider: string | null;
  model: string | null;
  createdAt: string;
  approvedAt: string | null;
};

type DemoLead = {
  id: string;
  name: string;
  companyName: string | null;
  email: string | null;
};

function formatDate(value: string): string {
  return new Date(value).toLocaleString();
}

function classificationBadge(value: string | null): string {
  switch (value) {
    case "interested":
    case "meeting_requested":
      return "bg-emerald-500/15 text-emerald-300";
    case "needs_more_information":
    case "follow_up_later":
      return "bg-amber-500/15 text-amber-300";
    case "not_interested":
    case "unsubscribe":
      return "bg-red-500/15 text-red-300";
    case "out_of_office":
      return "bg-slate-500/15 text-slate-300";
    default:
      return "bg-muted text-muted-foreground";
  }
}

export function InboxWorkspace({
  conversations,
  selectedConversationId,
  messages,
  drafts,
  demoLeads,
  canReply,
  canClassify,
  demoMode,
}: {
  conversations: Conversation[];
  selectedConversationId: string | null;
  messages: Message[];
  drafts: ReplyDraft[];
  demoLeads: DemoLead[];
  canReply: boolean;
  canClassify: boolean;
  demoMode: boolean;
}) {
  const router = useRouter();
  const selected =
    conversations.find((item) => item.id === selectedConversationId) ?? null;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [simLeadId, setSimLeadId] = useState(demoLeads[0]?.id ?? "");
  const [simSubject, setSimSubject] = useState("");
  const [simBody, setSimBody] = useState("");
  const lastInbound = [...messages].reverse().find((item) => item.direction === "inbound");

  async function post(url: string, body: unknown, method = "POST") {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(await readApiError(response));
    return response.json().catch(() => null);
  }

  async function simulate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected && !simLeadId) return;
    setBusy("simulate");
    setError(null);
    setNotice(null);
    try {
      await post("/api/inbox/simulate", {
        conversationId: selected?.id,
        leadId: selected ? undefined : simLeadId,
        subject: simSubject.trim() || undefined,
        body: simBody.trim(),
      });
      setSimBody("");
      setSimSubject("");
      setNotice("Synthetic inbound reply recorded. Classification is running.");
      window.setTimeout(() => router.refresh(), 1200);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not simulate a reply");
    } finally {
      setBusy(null);
    }
  }

  async function setConversationStatus(status: string) {
    if (!selected) return;
    setBusy("status");
    setError(null);
    setNotice(null);
    try {
      await post(`/api/inbox/${selected.id}`, { status }, "PATCH");
      setNotice(`Conversation marked ${status}.`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update the conversation");
    } finally {
      setBusy(null);
    }
  }

  async function correctClassification(messageId: string, classification: string) {
    if (!selected) return;
    setBusy(`classify:${messageId}`);
    setError(null);
    setNotice(null);
    try {
      await post(
        `/api/inbox/${selected.id}/messages/${messageId}`,
        { classification },
        "PATCH",
      );
      setNotice("Classification updated.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update classification");
    } finally {
      setBusy(null);
    }
  }

  async function generateReply() {
    if (!selected) return;
    setBusy("generate");
    setError(null);
    setNotice(null);
    try {
      await post("/api/replies", {
        conversationId: selected.id,
        sourceMessageId: lastInbound?.id ?? undefined,
      });
      setNotice("Reply draft requested. It will appear here for review.");
      window.setTimeout(() => router.refresh(), 1200);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not request a reply draft");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold">Conversations</h2>
          <button
            type="button"
            onClick={() => router.refresh()}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Refresh
          </button>
        </div>
        {conversations.length ? (
          <ul className="max-h-[70vh] divide-y divide-border overflow-y-auto">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <Link
                  href={`/dashboard/inbox?conversation=${conversation.id}`}
                  className={`block px-4 py-3 text-sm transition-colors hover:bg-accent/50 ${
                    conversation.id === selectedConversationId ? "bg-accent/60" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{conversation.leadName}</span>
                    {conversation.status !== "open" ? (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                        {conversation.status}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {conversation.subject || "No subject"}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {formatDate(conversation.lastMessageAt)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-8 text-sm text-muted-foreground">
            No conversations yet. Use the demo simulator or the signed inbound webhook.
          </p>
        )}
      </aside>

      <section className="space-y-5">
        {error ? (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300">
            {notice}
          </p>
        ) : null}

        {selected ? (
          <>
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">{selected.leadName}</h2>
                    {selected.isDemo ? (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-300">
                        Demo lead
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {selected.subject || "No subject"}
                    {selected.companyName ? ` · ${selected.companyName}` : ""}
                    {selected.email ? ` · ${selected.email}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selected.status}
                    disabled={!canReply || busy === "status"}
                    onChange={(event) => setConversationStatus(event.target.value)}
                    className="h-9 rounded-md border border-border bg-background px-2 text-xs"
                  >
                    <option value="open">open</option>
                    <option value="snoozed">snoozed</option>
                    <option value="closed">closed</option>
                  </select>
                  <Link
                    href={`/dashboard/meetings?conversation=${selected.id}`}
                    className="inline-flex h-9 items-center rounded-md border border-border px-3 text-xs font-medium hover:bg-accent"
                  >
                    Book meeting
                  </Link>
                  {canReply ? (
                    <button
                      type="button"
                      disabled={busy === "generate" || !lastInbound}
                      onClick={generateReply}
                      className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-60"
                    >
                      {busy === "generate" ? "Drafting…" : "Draft reply"}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {messages.length ? (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`rounded-xl border p-4 ${
                      message.direction === "inbound"
                        ? "border-border bg-card"
                        : "border-primary/30 bg-primary/5"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-medium uppercase tracking-wide">
                          {message.direction === "inbound" ? "Inbound" : "Outbound"}
                        </span>
                        <span>{formatDate(message.createdAt)}</span>
                        {message.isDemo ? (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] uppercase tracking-wide text-amber-300">
                            demo
                          </span>
                        ) : null}
                        {message.provider ? <span>· {message.provider}</span> : null}
                      </div>
                      {message.direction === "inbound" ? (
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${classificationBadge(message.classification)}`}
                          >
                            {message.classification ?? "unclassified"}
                            {message.confidence !== null
                              ? ` · ${Math.round(message.confidence * 100)}%`
                              : ""}
                          </span>
                          {canClassify ? (
                            <select
                              value={message.classification ?? "other"}
                              disabled={busy === `classify:${message.id}`}
                              onChange={(event) =>
                                correctClassification(message.id, event.target.value)
                              }
                              className="h-7 rounded border border-border bg-background px-1 text-[11px]"
                              title="Correct the classification"
                            >
                              {CLASSIFICATIONS.map((option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              ))}
                            </select>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
                      {message.body}
                    </p>
                  </div>
                ))
              ) : (
                <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
                  No messages in this conversation yet.
                </p>
              )}
            </div>

            {drafts.length ? (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Reply drafts</h3>
                {drafts.map((draft) => (
                  <DraftCard
                    key={`${draft.id}:${draft.status}:${draft.body.length}:${draft.subject.length}`}
                    draft={draft}
                    canReply={canReply}
                    onChanged={() => router.refresh()}
                  />
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <div className="rounded-xl border border-border bg-card p-8 text-sm text-muted-foreground">
            Select a conversation to read replies and review drafts.
          </div>
        )}

        {demoMode && canClassify && (!selected || selected.isDemo) ? (
          <form
            onSubmit={simulate}
            className="rounded-xl border border-dashed border-border bg-card p-5"
          >
            <h3 className="text-sm font-semibold">Simulate an inbound reply (demo)</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Stores a clearly labelled synthetic inbound message for a demo lead. It
              never contacts a real mailbox and no real person is represented.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1 block font-medium">Demo lead</span>
                <select
                  value={simLeadId}
                  onChange={(event) => setSimLeadId(event.target.value)}
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                >
                  {demoLeads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.name}
                      {lead.companyName ? ` · ${lead.companyName}` : ""}
                      {lead.email ? ` · ${lead.email}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1 block font-medium">Subject</span>
                <input
                  value={simSubject}
                  onChange={(event) => setSimSubject(event.target.value)}
                  placeholder="Re: your note"
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                />
              </label>
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1 block font-medium">Message</span>
                <textarea
                  required
                  value={simBody}
                  onChange={(event) => setSimBody(event.target.value)}
                  rows={3}
                  placeholder="e.g. Interested — can you share pricing and a few times for a call?"
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={busy === "simulate" || !simBody.trim() || (!selected && !simLeadId)}
              className="mt-3 inline-flex h-9 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-60"
            >
              {busy === "simulate" ? "Recording…" : "Record synthetic reply"}
            </button>
          </form>
        ) : null}
      </section>
    </div>
  );
}

function DraftCard({
  draft,
  canReply,
  onChanged,
}: {
  draft: ReplyDraft;
  canReply: boolean;
  onChanged: () => void;
}) {
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const locked = ["sent", "cancelled", "sending"].includes(draft.status);

  async function request(url: string, payload: unknown, method = "PATCH") {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(await readApiError(response));
  }

  async function act(action: "save" | "approve" | "reject" | "send") {
    setBusy(action);
    setError(null);
    try {
      if (action === "save") {
        await request(`/api/replies/${draft.id}`, { subject, body });
      } else if (action === "approve") {
        await request(`/api/replies/${draft.id}`, {
          subject,
          body,
          status: "approved",
        });
      } else if (action === "reject") {
        await request(`/api/replies/${draft.id}`, { status: "rejected" });
      } else {
        await request(`/api/replies/${draft.id}/send`, { confirm: true }, "POST");
      }
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update the reply");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="rounded-full bg-muted px-2 py-0.5 font-medium uppercase tracking-wide">
            {draft.status}
          </span>
          <span>{formatDate(draft.createdAt)}</span>
          {draft.isDemo ? (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] uppercase tracking-wide text-amber-300">
              demo draft
            </span>
          ) : null}
          {draft.provider ? <span>· {draft.provider}</span> : null}
          {draft.model ? <span>· {draft.model}</span> : null}
        </div>
      </div>

      <label className="mt-3 block text-sm">
        <span className="mb-1 block font-medium">Subject</span>
        <input
          value={subject}
          disabled={locked || !canReply}
          onChange={(event) => setSubject(event.target.value)}
          className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm disabled:opacity-70"
        />
      </label>
      <label className="mt-3 block text-sm">
        <span className="mb-1 block font-medium">Body</span>
        <textarea
          value={body}
          disabled={locked || !canReply}
          onChange={(event) => setBody(event.target.value)}
          rows={8}
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm disabled:opacity-70"
        />
      </label>

      <p className="mt-2 text-xs text-muted-foreground">
        AI drafts never send automatically. Approve the copy, then confirm the send.
      </p>
      {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}

      {canReply && !locked ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => act("save")}
            className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium disabled:opacity-60"
          >
            {busy === "save" ? "Saving…" : "Save changes"}
          </button>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => act("approve")}
            className="inline-flex h-8 items-center rounded-md border border-emerald-500/40 px-3 text-xs font-medium text-emerald-300 disabled:opacity-60"
          >
            {busy === "approve" ? "Approving…" : "Approve"}
          </button>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => act("reject")}
            className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium disabled:opacity-60"
          >
            Reject
          </button>
          <button
            type="button"
            disabled={Boolean(busy) || draft.status !== "approved"}
            onClick={() => act("send")}
            className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-60"
            title={
              draft.status === "approved"
                ? "Send this approved reply"
                : "Approve the reply before sending"
            }
          >
            {busy === "send" ? "Sending…" : "Send reply"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
