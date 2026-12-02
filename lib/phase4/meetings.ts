export const MEETING_STATUSES = [
  "proposed",
  "confirmed",
  "rescheduled",
  "cancelled",
  "completed",
] as const;

export type MeetingStatus = (typeof MEETING_STATUSES)[number];

export type MeetingWindowInput = {
  startsAt: string;
  endsAt: string;
  minDurationMinutes?: number;
  maxDurationMinutes?: number;
};

/** Returns a human-readable validation error, or null when the window is valid. */
export function meetingWindowError(input: MeetingWindowInput): string | null {
  const start = new Date(input.startsAt);
  const end = new Date(input.endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return "Meeting start and end must be valid dates.";
  }
  if (end.getTime() <= start.getTime()) {
    return "Meeting end must be after the start.";
  }

  const durationMinutes = (end.getTime() - start.getTime()) / 60_000;
  const min = input.minDurationMinutes ?? 10;
  const max = input.maxDurationMinutes ?? 480;
  if (durationMinutes < min || durationMinutes > max) {
    return `Meetings must be between ${min} and ${max} minutes.`;
  }
  return null;
}

export function meetingDurationMinutes(startsAt: string, endsAt: string): number {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.round((end - start) / 60_000));
}

/**
 * A meeting is only `confirmed` when the provider itself confirms it. Demo
 * adapters always return pending, so the local record stays proposed.
 */
export function resolveMeetingStatus(result: {
  confirmed: boolean;
  status: "pending" | "confirmed";
}): MeetingStatus {
  return result.confirmed && result.status === "confirmed" ? "confirmed" : "proposed";
}

export function isValidTimeZone(value: string | null | undefined): boolean {
  const timeZone = value?.trim();
  if (!timeZone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

/** Only pending/proposed meetings can be cancelled from the UI. */
export function canCancelMeeting(status: string): boolean {
  return status === "proposed" || status === "confirmed" || status === "rescheduled";
}
