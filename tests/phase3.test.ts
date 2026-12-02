import { describe, expect, it } from "vitest";
import {
  campaignApprovalBlockers,
  canTransitionCampaign,
  dateKeyInTimeZone,
  evaluateSendEligibility,
  isWithinSendingWindow,
  parseClock,
  formatClock,
} from "@/lib/phase3/campaign";
import {
  appendUnsubscribeFooter,
  buildOutreachPrompt,
  renderTemplate,
  sanitizeBody,
  sanitizeSubject,
} from "@/lib/phase3/outreach";
import {
  buildUnsubscribeUrl,
  createUnsubscribeToken,
  emailDomain,
  escapeLikePattern,
  findSuppression,
  getUnsubscribeSecret,
  isSuppressed,
  isValidEmail,
  normalizeDomain,
  normalizeEmail,
  verifyUnsubscribeToken,
} from "@/lib/phase3/suppression";

const approvedInput = {
  campaignStatus: "scheduled",
  approvedAt: "2026-01-01T00:00:00.000Z",
  leadStatus: "qualified",
  email: "Person@Example.com",
  verificationStatus: "verified",
  isDemo: false,
  requiresVerifiedEmail: true,
  suppressed: false,
  alreadySent: false,
};

describe("Phase 3 campaign state machine", () => {
  it("only allows documented transitions", () => {
    expect(canTransitionCampaign("draft", "review")).toBe(true);
    expect(canTransitionCampaign("draft", "approved")).toBe(true);
    expect(canTransitionCampaign("approved", "scheduled")).toBe(true);
    expect(canTransitionCampaign("scheduled", "active")).toBe(true);
    expect(canTransitionCampaign("active", "paused")).toBe(true);
    expect(canTransitionCampaign("paused", "active")).toBe(true);
    expect(canTransitionCampaign("completed", "active")).toBe(false);
    expect(canTransitionCampaign("archived", "draft")).toBe(false);
    expect(canTransitionCampaign("draft", "active")).toBe(false);
    expect(canTransitionCampaign("bogus", "draft")).toBe(false);
  });

  it("requires enabled steps and enrolled leads before approval", () => {
    expect(
      campaignApprovalBlockers({ status: "draft", enabledSequences: 0, enrolledLeads: 0 }),
    ).toHaveLength(2);
    expect(
      campaignApprovalBlockers({ status: "approved", enabledSequences: 1, enrolledLeads: 1 }),
    ).toContain("Only draft or review campaigns can be approved.");
    expect(
      campaignApprovalBlockers({ status: "review", enabledSequences: 2, enrolledLeads: 3 }),
    ).toEqual([]);
  });

  it("parses and formats 24-hour clocks", () => {
    expect(parseClock("09:00")).toBe(540);
    expect(parseClock("09:00:00")).toBe(540);
    expect(parseClock("23:59")).toBe(1439);
    expect(parseClock("24:00")).toBe(1440);
    expect(parseClock("24:30")).toBeNull();
    expect(parseClock("9:5")).toBeNull();
    expect(parseClock("nonsense")).toBeNull();
    expect(formatClock(540)).toBe("09:00");
    expect(formatClock(-10)).toBe("00:00");
  });

  it("evaluates sending windows including overnight windows", () => {
    const noonUtc = new Date("2026-01-01T12:00:00.000Z");
    expect(
      isWithinSendingWindow({ now: noonUtc, start: "09:00", end: "17:00", timeZone: "UTC" }),
    ).toBe(true);
    expect(
      isWithinSendingWindow({ now: noonUtc, start: "13:00", end: "17:00", timeZone: "UTC" }),
    ).toBe(false);
    expect(
      isWithinSendingWindow({ now: noonUtc, start: "17:00", end: "09:00", timeZone: "UTC" }),
    ).toBe(false);
    expect(
      isWithinSendingWindow({
        now: new Date("2026-01-01T20:00:00.000Z"),
        start: "17:00",
        end: "09:00",
        timeZone: "UTC",
      }),
    ).toBe(true);
    expect(
      isWithinSendingWindow({ now: noonUtc, start: null, end: null, timeZone: "UTC" }),
    ).toBe(true);
  });

  it("derives a stable date key in the campaign timezone", () => {
    const instant = new Date("2026-01-01T23:30:00.000Z");
    expect(dateKeyInTimeZone(instant, "UTC")).toBe("2026-01-01");
    expect(dateKeyInTimeZone(instant, "Africa/Lagos")).toBe("2026-01-02");
  });

  it("blocks delivery without approval, verification or clean suppression state", () => {
    expect(evaluateSendEligibility(approvedInput).code).toBe("ok");
    expect(
      evaluateSendEligibility({ ...approvedInput, campaignStatus: "approved" }).code,
    ).toBe("campaign_not_ready");
    expect(
      evaluateSendEligibility({ ...approvedInput, approvedAt: null }).code,
    ).toBe("campaign_not_approved");
    expect(evaluateSendEligibility({ ...approvedInput, alreadySent: true }).code).toBe(
      "already_sent",
    );
    expect(evaluateSendEligibility({ ...approvedInput, email: "" }).code).toBe(
      "missing_email",
    );
    expect(evaluateSendEligibility({ ...approvedInput, email: "not-an-email" }).code).toBe(
      "invalid_email",
    );
    expect(
      evaluateSendEligibility({ ...approvedInput, leadStatus: "unsubscribed" }).code,
    ).toBe("unsubscribed");
    expect(evaluateSendEligibility({ ...approvedInput, suppressed: true }).code).toBe(
      "suppressed",
    );
    expect(
      evaluateSendEligibility({
        ...approvedInput,
        verificationStatus: "unverified",
      }).code,
    ).toBe("unverified");
    expect(
      evaluateSendEligibility({
        ...approvedInput,
        verificationStatus: "unverified",
        isDemo: true,
      }).code,
    ).toBe("ok");
  });
});

describe("Phase 3 suppression and unsubscribe tokens", () => {
  it("normalizes emails and domains consistently", () => {
    expect(normalizeEmail("  Person@Example.COM ")).toBe("person@example.com");
    expect(normalizeDomain("@Example.COM")).toBe("example.com");
    expect(normalizeDomain("https://Example.com/path")).toBe("example.com");
    expect(normalizeDomain("example.com.")).toBe("example.com");
    expect(emailDomain("person@Example.com")).toBe("example.com");
    expect(emailDomain("no-at-sign")).toBeNull();
    expect(isValidEmail("person@example.com")).toBe(true);
    expect(isValidEmail("person@example")).toBe(false);
  });

  it("escapes LIKE wildcards in literal filters", () => {
    expect(escapeLikePattern("a_b%c\\d")).toBe("a\\_b\\%c\\\\d");
  });

  it("matches suppression entries by email first, then domain", () => {
    const entries = [
      { email: "blocked@example.com", reason: "complaint" },
      { domain: "spam.example", reason: "bounce" },
    ];
    expect(findSuppression("BLOCKED@example.com", entries)).toEqual({
      type: "email",
      value: "blocked@example.com",
      reason: "complaint",
    });
    expect(findSuppression("anyone@spam.example", entries)).toEqual({
      type: "domain",
      value: "spam.example",
      reason: "bounce",
    });
    expect(findSuppression("someone@other.example", entries)).toBeNull();
    expect(isSuppressed("blocked@example.com", entries)).toBe(true);
    expect(isSuppressed("", entries)).toBe(false);
  });

  it("signs, verifies and rejects tampered unsubscribe tokens", () => {
    const secret = "test-secret-value";
    const token = createUnsubscribeToken({
      orgId: "11111111-1111-4111-8111-111111111111",
      email: "Person@Example.com",
      secret,
    });
    expect(verifyUnsubscribeToken(token, secret)).toEqual({
      orgId: "11111111-1111-4111-8111-111111111111",
      email: "person@example.com",
    });
    expect(verifyUnsubscribeToken(token, "different-secret")).toBeNull();
    expect(verifyUnsubscribeToken(`${token}x`, secret)).toBeNull();
    expect(verifyUnsubscribeToken("missing-signature", secret)).toBeNull();

    const [payload, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ o: "22222222-2222-4222-8222-222222222222", e: "evil@example.com" }),
    ).toString("base64url");
    expect(verifyUnsubscribeToken(`${forged}.${signature}`, secret)).toBeNull();
    expect(payload.length).toBeGreaterThan(0);
  });

  it("builds a trimmed unsubscribe URL", () => {
    const url = buildUnsubscribeUrl({
      appUrl: "https://app.example.com/",
      orgId: "11111111-1111-4111-8111-111111111111",
      email: "person@example.com",
      secret: "secret",
    });
    expect(url.startsWith("https://app.example.com/api/unsubscribe?token=")).toBe(true);
  });

  it("requires a secret outside demo mode", () => {
    expect(getUnsubscribeSecret({ LEADSTAR_UNSUBSCRIBE_SECRET: " configured " })).toBe(
      "configured",
    );
    expect(getUnsubscribeSecret({ LEADSTAR_DEMO_MODE: "true" })).toBeTruthy();
    expect(() =>
      getUnsubscribeSecret({ LEADSTAR_DEMO_MODE: "false", NODE_ENV: "production" }),
    ).toThrow();
  });
});

describe("Phase 3 outreach drafting helpers", () => {
  it("sanitizes subjects and bodies", () => {
    expect(sanitizeSubject("  Hello\r\nworld\t!  ")).toBe("Hello world !");
    expect(sanitizeSubject("x".repeat(300))).toHaveLength(200);
    expect(sanitizeBody("  line one\r\nline two\u0000  ")).toBe("line one\nline two");
  });

  it("renders template variables and blanks unknown tokens", () => {
    const rendered = renderTemplate(
      "Hi {{ first_name }}, welcome to {{company}} — {{unknown}}",
      { first_name: "Ada", company: "Example Logistics" },
    );
    expect(rendered).toBe("Hi Ada, welcome to Example Logistics — ");
  });

  it("appends a single unsubscribe footer", () => {
    const url = "https://app.example.com/api/unsubscribe?token=abc";
    const once = appendUnsubscribeFooter("Body text", url, false);
    expect(once).toContain("Unsubscribe:");
    expect(once).toContain(url);
    const twice = appendUnsubscribeFooter(once, url, false);
    expect(twice).toBe(once);
    expect(appendUnsubscribeFooter("Body", url, true)).toContain("not transmitted");
  });

  it("builds a prompt that forbids inventing facts", () => {
    const prompt = buildOutreachPrompt({
      lead: {
        fullName: "Synthetic Lead",
        companyName: "Example Co",
        isDemo: true,
      },
      channel: "email",
      purpose: "intro",
      tone: "professional",
      instructions: "Keep it short",
    });
    expect(prompt.system).toContain("Never invent");
    expect(prompt.prompt).toContain("Synthetic Lead");
    expect(prompt.prompt).toContain("Keep it short");
  });
});
