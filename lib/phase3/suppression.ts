import { createHmac, timingSafeEqual } from "node:crypto";
import { isDemoProviderMode } from "../providers";
import { ProviderNotConfiguredError } from "../providers/errors";

export type SuppressionEntry = {
  email?: string | null;
  domain?: string | null;
  reason?: string | null;
};

export type SuppressionMatch = {
  type: "email" | "domain";
  value: string;
  reason: string;
};

export const SUPPRESSION_REASONS = [
  "manual",
  "unsubscribe",
  "bounce",
  "complaint",
  "legal",
] as const;
export type SuppressionReason = (typeof SUPPRESSION_REASONS)[number];

const DEMO_UNSUBSCRIBE_SECRET = "leadstar-demo-unsubscribe-secret";

export function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

/** Escape Postgres LIKE wildcards when a literal value is used in an ilike filter. */
export function escapeLikePattern(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function normalizeDomain(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    .replace(/\.$/, "");
}

export function emailDomain(email: string): string | null {
  const normalized = normalizeEmail(email);
  const at = normalized.lastIndexOf("@");
  if (at <= 0 || at === normalized.length - 1) return null;
  return normalizeDomain(normalized.slice(at + 1));
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function findSuppression(
  email: string,
  entries: SuppressionEntry[],
): SuppressionMatch | null {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const domain = emailDomain(normalized);

  for (const entry of entries) {
    if (!entry) continue;
    const entryEmail = normalizeEmail(entry.email);
    if (entryEmail && entryEmail === normalized) {
      return {
        type: "email",
        value: entryEmail,
        reason: entry.reason || "manual",
      };
    }
  }
  for (const entry of entries) {
    if (!entry) continue;
    const entryDomain = normalizeDomain(entry.domain);
    if (entryDomain && domain && entryDomain === domain) {
      return {
        type: "domain",
        value: entryDomain,
        reason: entry.reason || "manual",
      };
    }
  }
  return null;
}

export function isSuppressed(
  email: string,
  entries: SuppressionEntry[],
): boolean {
  return Boolean(findSuppression(email, entries));
}

export function getUnsubscribeSecret(
  env: Record<string, string | undefined> = process.env,
): string {
  const configured = env.LEADSTAR_UNSUBSCRIBE_SECRET?.trim();
  if (configured) return configured;
  if (isDemoProviderMode(env)) return DEMO_UNSUBSCRIBE_SECRET;
  throw new ProviderNotConfiguredError(
    "unsubscribe",
    "LEADSTAR_UNSUBSCRIBE_SECRET is required to create unsubscribe links outside demo mode",
  );
}

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createUnsubscribeToken(input: {
  orgId: string;
  email: string;
  secret: string;
}): string {
  const payload = Buffer.from(
    JSON.stringify({
      o: input.orgId,
      e: normalizeEmail(input.email),
    }),
    "utf8",
  ).toString("base64url");
  return `${payload}.${signPayload(payload, input.secret)}`;
}

export function verifyUnsubscribeToken(
  token: string,
  secret: string,
): { orgId: string; email: string } | null {
  const trimmed = token.trim();
  const separator = trimmed.lastIndexOf(".");
  if (separator <= 0 || separator === trimmed.length - 1) return null;
  const payload = trimmed.slice(0, separator);
  const signature = trimmed.slice(separator + 1);
  const expected = signPayload(payload, secret);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length) return null;
  if (!timingSafeEqual(actualBuffer, expectedBuffer)) return null;

  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (
      typeof record.o !== "string" ||
      typeof record.e !== "string" ||
      !record.o ||
      !isValidEmail(record.e)
    ) {
      return null;
    }
    return { orgId: record.o, email: normalizeEmail(record.e) };
  } catch {
    return null;
  }
}

export function buildUnsubscribeUrl(input: {
  appUrl: string;
  orgId: string;
  email: string;
  secret: string;
}): string {
  const token = createUnsubscribeToken(input);
  const base = input.appUrl.replace(/\/+$/, "");
  return `${base}/api/unsubscribe?token=${encodeURIComponent(token)}`;
}
