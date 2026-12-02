import { isValidEmail, normalizeEmail } from "./suppression";

export const CAMPAIGN_STATUSES = [
  "draft",
  "discovery",
  "review",
  "approved",
  "scheduled",
  "active",
  "paused",
  "completed",
  "failed",
  "archived",
] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const CAMPAIGN_TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  draft: ["review", "approved", "archived"],
  discovery: ["draft", "review", "archived"],
  review: ["draft", "approved", "archived"],
  approved: ["scheduled", "paused", "draft", "archived"],
  scheduled: ["active", "paused", "completed", "archived"],
  active: ["paused", "completed", "archived"],
  paused: ["scheduled", "active", "completed", "archived"],
  completed: ["archived"],
  failed: ["draft", "archived"],
  archived: [],
};

export function isCampaignStatus(value: unknown): value is CampaignStatus {
  return (
    typeof value === "string" &&
    (CAMPAIGN_STATUSES as readonly string[]).includes(value)
  );
}

export function canTransitionCampaign(
  from: string,
  to: string,
): boolean {
  if (!isCampaignStatus(from) || !isCampaignStatus(to)) return false;
  if (from === to) return true;
  return CAMPAIGN_TRANSITIONS[from].includes(to);
}

export function parseClock(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 24 || minutes < 0 || minutes > 59) return null;
  if (hours === 24 && minutes !== 0) return null;
  return hours * 60 + minutes;
}

export function formatClock(minutes: number): string {
  const rounded = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)));
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function safeTimeZone(timeZone: string | null | undefined): string {
  const candidate = (timeZone || "UTC").trim();
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return "UTC";
  }
}

export function minutesInTimeZone(
  date: Date,
  timeZone: string | null | undefined,
): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: safeTimeZone(timeZone),
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return (hour % 24) * 60 + minute;
}

export function dateKeyInTimeZone(
  date: Date,
  timeZone: string | null | undefined,
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function isWithinSendingWindow(input: {
  now: Date;
  start: string | null | undefined;
  end: string | null | undefined;
  timeZone: string | null | undefined;
}): boolean {
  const start = parseClock(input.start);
  const end = parseClock(input.end);
  if (start === null || end === null) return true;
  if (start === end) return true;

  const current = minutesInTimeZone(input.now, input.timeZone);
  if (start < end) return current >= start && current < end;
  // Overnight window, for example 21:00–06:00.
  return current >= start || current < end;
}

export type SendEligibilityInput = {
  campaignStatus: string;
  approvedAt: string | null;
  leadStatus: string;
  email: string | null;
  verificationStatus: string;
  isDemo: boolean;
  requiresVerifiedEmail: boolean;
  suppressed: boolean;
  alreadySent: boolean;
};

export type SendEligibilityCode =
  | "ok"
  | "campaign_not_ready"
  | "campaign_not_approved"
  | "already_sent"
  | "missing_email"
  | "invalid_email"
  | "unsubscribed"
  | "suppressed"
  | "unverified";

const BLOCKER_REASONS: Record<Exclude<SendEligibilityCode, "ok">, string> = {
  campaign_not_ready: "Campaign is not approved or scheduled for delivery.",
  campaign_not_approved: "Campaign has no human approval record.",
  already_sent: "This sequence step was already sent to the lead.",
  missing_email: "Lead has no business email address.",
  invalid_email: "Lead email address is not valid.",
  unsubscribed: "Lead has unsubscribed from outreach.",
  suppressed: "Address matches the organization suppression list.",
  unverified: "Email is not verified and this campaign requires verified addresses.",
};

export function evaluateSendEligibility(input: SendEligibilityInput): {
  ok: boolean;
  code: SendEligibilityCode;
  reason: string;
} {
  const blocked = (code: Exclude<SendEligibilityCode, "ok">) => ({
    ok: false,
    code,
    reason: BLOCKER_REASONS[code],
  });

  if (input.campaignStatus !== "scheduled" && input.campaignStatus !== "active") {
    return blocked("campaign_not_ready");
  }
  if (!input.approvedAt) return blocked("campaign_not_approved");
  if (input.alreadySent) return blocked("already_sent");

  const email = normalizeEmail(input.email);
  if (!email) return blocked("missing_email");
  if (!isValidEmail(email)) return blocked("invalid_email");
  if (input.leadStatus === "unsubscribed") return blocked("unsubscribed");
  if (input.suppressed) return blocked("suppressed");
  if (
    input.requiresVerifiedEmail &&
    !input.isDemo &&
    input.verificationStatus !== "verified"
  ) {
    return blocked("unverified");
  }

  return { ok: true, code: "ok", reason: "Eligible for delivery." };
}

export function campaignApprovalBlockers(input: {
  status: string;
  enabledSequences: number;
  enrolledLeads: number;
}): string[] {
  const blockers: string[] = [];
  if (input.status !== "draft" && input.status !== "review") {
    blockers.push("Only draft or review campaigns can be approved.");
  }
  if (input.enabledSequences < 1) {
    blockers.push("Add at least one enabled sequence step.");
  }
  if (input.enrolledLeads < 1) {
    blockers.push("Enroll at least one lead.");
  }
  return blockers;
}
