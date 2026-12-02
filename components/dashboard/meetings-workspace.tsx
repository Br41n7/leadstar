"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { readApiError } from "@/lib/api-client";
import { canCancelMeeting } from "@/lib/phase4/meetings";

type Target = {
  key: string;
  leadId: string;
  conversationId: string | null;
  name: string;
  companyName: string | null;
  email: string | null;
  isDemo: boolean;
};

type Meeting = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  status: string;
  provider: string | null;
  providerEventId: string | null;
  isDemo: boolean;
  notes: string | null;
  leadName: string | null;
  companyName: string | null;
  email: string | null;
};

type Slot = {
  start: string;
  end: string;
  timeZone: string;
  source?: string;
  isDemo?: boolean;
};

function toLocalInput(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function formatDateTime(value: string, timeZone: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return date.toLocaleString("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone,
    });
  } catch {
    return date.toLocaleString("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }
}

function statusBadge(status: string): string {
  switch (status) {
    case "confirmed":
      return "bg-emerald-500/15 text-emerald-300";
    case "proposed":
    case "rescheduled":
      return "bg-amber-500/15 text-amber-300";
    case "cancelled":
      return "bg-red-500/15 text-red-300";
    case "completed":
      return "bg-sky-500/15 text-sky-300";
    default:
      return "bg-muted text-muted-foreground";
  }
}

export function MeetingsWorkspace({
  meetings,
  targets,
  defaultTargetKey,
  canManage,
  demoMode,
}: {
  meetings: Meeting[];
  targets: Target[];
  defaultTargetKey: string;
  canManage: boolean;
  demoMode: boolean;
}) {
  const router = useRouter();
  const [targetKey, setTargetKey] = useState(defaultTargetKey);
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [timeZone, setTimeZone] = useState("UTC");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlotStart, setSelectedSlotStart] = useState("");
  const [availabilityProvider, setAvailabilityProvider] = useState<string | null>(
    null,
  );
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60_000);
    setRangeStart(toLocalInput(now));
    setRangeEnd(toLocalInput(nextWeek));
    setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  }, []);

  const target = targets.find((item) => item.key === targetKey) ?? targets[0] ?? null;
  const selectedSlot =
    slots.find((slot) => slot.start === selectedSlotStart) ?? null;

  async function post(url: string, body: unknown) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(await readApiError(response));
    return response.json().catch(() => null);
  }

  function targetPayload(): Record<string, string> {
    if (!target) return {};
    return target.conversationId
      ? { conversationId: target.conversationId }
      : { leadId: target.leadId };
  }

  async function lookupAvailability() {
    if (!target) return;
    setBusy("availability");
    setError(null);
    setNotice(null);
    setSlots([]);
    setSelectedSlotStart("");
    setAvailabilityProvider(null);
    try {
      const from = new Date(rangeStart);
      const to = new Date(rangeEnd);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
        throw new Error("Choose a valid availability window.");
      }
      if (to.getTime() <= from.getTime()) {
        throw new Error("The end of the window must be after the start.");
      }
      const data = (await post("/api/meetings/availability", {
        ...targetPayload(),
        from: from.toISOString(),
        to: to.toISOString(),
        durationMinutes,
        timeZone,
      })) as {
        slots?: Slot[];
        provider?: string;
        isDemo?: boolean;
      } | null;
      const nextSlots = data?.slots ?? [];
      setSlots(nextSlots);
      setAvailabilityProvider(data?.provider ?? null);
      if (!nextSlots.length) {
        setNotice("No availability was returned for that window.");
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not look up availability.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function bookMeeting(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || !selectedSlot) {
      setError("Choose a lead and an available slot first.");
      return;
    }
    if (!confirmed || !canManage) {
      setError("Explicit confirmation is required before booking.");
      return;
    }

    setBusy("book");
    setError(null);
    setNotice(null);
    try {
      const data = (await post("/api/meetings", {
        ...targetPayload(),
        title: title.trim() || `Call with ${target.name}`,
        startsAt: selectedSlot.start,
        endsAt: selectedSlot.end,
        timeZone: selectedSlot.timeZone || timeZone,
        notes: notes.trim() || undefined,
        confirm: true,
      })) as {
        meeting?: { status?: string; is_demo?: boolean };
      } | null;
      const status = data?.meeting?.status ?? "proposed";
      setNotice(
        status === "confirmed"
          ? "Meeting confirmed by the calendar provider."
          : "Meeting recorded as proposed. A demo calendar never confirms a booking.",
      );
      setSlots([]);
      setSelectedSlotStart("");
      setConfirmed(false);
      setNotes("");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not book the meeting.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function cancelMeeting(meeting: Meeting) {
    if (
      !window.confirm(
        `Cancel "${meeting.title}" on ${formatDateTime(meeting.startsAt, meeting.timeZone)}?`,
      )
    ) {
      return;
    }
    setBusy(`cancel:${meeting.id}`);
    setError(null);
    setNotice(null);
    try {
      await post(`/api/meetings/${meeting.id}/cancel`, {
        confirm: true,
        reason: "Cancelled by a workspace user",
      });
      setNotice("Meeting cancelled.");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not cancel the meeting.",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">Book a meeting</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Availability is read from the configured calendar provider. The booking
          is created only after you confirm it below.
        </p>
        {demoMode ? (
          <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Demo calendar: returned slots are fictional and fixed in time. Demo
            bookings stay <span className="font-medium">proposed</span> because the
            provider never confirms them.
          </p>
        ) : null}

        {error ? (
          <p className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            {notice}
          </p>
        ) : null}

        {targets.length ? (
          <form onSubmit={bookMeeting} className="mt-4 space-y-4">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Lead</span>
              <select
                value={target?.key ?? ""}
                onChange={(event) => {
                  setTargetKey(event.target.value);
                  setSlots([]);
                  setSelectedSlotStart("");
                  setNotice(null);
                }}
                disabled={!canManage}
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              >
                {targets.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.name}
                    {item.companyName ? ` · ${item.companyName}` : ""}
                    {item.email ? ` · ${item.email}` : ""}
                    {item.isDemo ? " · demo" : ""}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Window start</span>
                <input
                  type="datetime-local"
                  value={rangeStart}
                  onChange={(event) => setRangeStart(event.target.value)}
                  disabled={!canManage}
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Window end</span>
                <input
                  type="datetime-local"
                  value={rangeEnd}
                  onChange={(event) => setRangeEnd(event.target.value)}
                  disabled={!canManage}
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Duration</span>
                <select
                  value={durationMinutes}
                  onChange={(event) => setDurationMinutes(Number(event.target.value))}
                  disabled={!canManage}
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                >
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Time zone</span>
                <input
                  value={timeZone}
                  onChange={(event) => setTimeZone(event.target.value)}
                  disabled={!canManage}
                  placeholder="UTC"
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={lookupAvailability}
              disabled={
                !canManage ||
                busy === "availability" ||
                !rangeStart ||
                !rangeEnd
              }
              className="inline-flex h-9 items-center rounded-md border border-border px-3 text-xs font-medium hover:bg-accent disabled:opacity-60"
            >
              {busy === "availability" ? "Checking…" : "Check availability"}
            </button>

            {slots.length ? (
              <fieldset>
                <legend className="mb-2 text-sm font-medium">
                  Available slots
                  {availabilityProvider ? (
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      via {availabilityProvider}
                    </span>
                  ) : null}
                </legend>
                <div className="space-y-2">
                  {slots.map((slot) => (
                    <label
                      key={slot.start}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${
                        selectedSlotStart === slot.start
                          ? "border-primary bg-primary/10"
                          : "border-border bg-background"
                      }`}
                    >
                      <span>
                        {formatDateTime(slot.start, slot.timeZone || timeZone)}
                        <span className="ml-2 text-xs text-muted-foreground">
                          {slot.timeZone || timeZone}
                        </span>
                      </span>
                      <input
                        type="radio"
                        name="slot"
                        value={slot.start}
                        checked={selectedSlotStart === slot.start}
                        onChange={() => setSelectedSlotStart(slot.start)}
                        className="size-4"
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}

            <label className="block text-sm">
              <span className="mb-1 block font-medium">Meeting title</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                disabled={!canManage}
                placeholder={target ? `Call with ${target.name}` : "Discovery call"}
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Notes</span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                disabled={!canManage}
                rows={3}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
            </label>

            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                disabled={!canManage}
                className="mt-0.5 size-4"
              />
              <span>
                I explicitly confirm this booking request. This is the human
                authorization step; nothing is booked before it is checked.
              </span>
            </label>

            <button
              type="submit"
              disabled={
                !canManage ||
                !selectedSlot ||
                !confirmed ||
                busy === "book"
              }
              className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
            >
              {busy === "book" ? "Booking…" : "Book selected slot"}
            </button>
          </form>
        ) : (
          <p className="mt-4 rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
            No bookable leads yet. Discover or import a lead first.
          </p>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Scheduled meetings</h2>
          <span className="text-xs text-muted-foreground">
            {meetings.length} total
          </span>
        </div>
        {meetings.length ? (
          meetings.map((meeting) => (
            <article
              key={meeting.id}
              className="rounded-xl border border-border bg-card p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-medium">{meeting.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {formatDateTime(meeting.startsAt, meeting.timeZone)} –{" "}
                    {formatDateTime(meeting.endsAt, meeting.timeZone)} ·{" "}
                    {meeting.timeZone}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {meeting.leadName ?? "No linked lead"}
                    {meeting.companyName ? ` · ${meeting.companyName}` : ""}
                    {meeting.email ? ` · ${meeting.email}` : ""}
                    {meeting.provider ? ` · ${meeting.provider}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${statusBadge(meeting.status)}`}
                  >
                    {meeting.status}
                  </span>
                  {meeting.isDemo ? (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] uppercase tracking-wide text-amber-300">
                      demo
                    </span>
                  ) : null}
                </div>
              </div>
              {meeting.notes ? (
                <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">
                  {meeting.notes}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  {meeting.providerEventId
                    ? `Provider event ${meeting.providerEventId}`
                    : "No provider event id"}
                </span>
                {canManage && canCancelMeeting(meeting.status) ? (
                  <button
                    type="button"
                    onClick={() => cancelMeeting(meeting)}
                    disabled={busy === `cancel:${meeting.id}`}
                    className="inline-flex h-8 items-center rounded-md border border-destructive/40 px-3 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-60"
                  >
                    {busy === `cancel:${meeting.id}` ? "Cancelling…" : "Cancel"}
                  </button>
                ) : null}
              </div>
            </article>
          ))
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
            <p className="font-medium">No meetings booked yet</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Check availability, choose a slot, and explicitly confirm the booking.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
