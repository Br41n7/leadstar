import { describe, expect, it, vi } from "vitest";
import {
  buildClassificationPrompt,
  clampConfidence,
  classifyDemoReply,
  classifyReply,
  isReplyClassification,
  leadStatusForReply,
  parseClassificationOutput,
  shouldDraftReply,
  REPLY_CLASSIFICATIONS,
} from "@/lib/phase4/classification";
import {
  buildReplyPrompt,
  generateReplyDraft,
  parseReplyOutput,
  replySubject,
} from "@/lib/phase4/replies";
import {
  canCancelMeeting,
  isValidTimeZone,
  meetingDurationMinutes,
  meetingWindowError,
  resolveMeetingStatus,
} from "@/lib/phase4/meetings";
import {
  signWebhookBody,
  verifyWebhookSignature,
} from "@/lib/phase4/webhook";
import {
  emailInboundWebhookSchema,
  inboundSimulateSchema,
  meetingAvailabilitySchema,
  meetingCancelSchema,
  meetingCreateSchema,
  replyDraftSendSchema,
  replyDraftUpdateSchema,
} from "@/lib/validation";
import type { AIProvider } from "@/lib/providers/types";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const LEAD_ID = "22222222-2222-4222-8222-222222222222";
const CONVERSATION_ID = "33333333-3333-4333-8333-333333333333";
const STARTS_AT = "2026-04-10T10:00:00.000Z";
const ENDS_AT = "2026-04-10T10:30:00.000Z";

const productionEnv = {
  LEADSTAR_DEMO_MODE: "false",
  NODE_ENV: "production",
} as Record<string, string | undefined>;

function fakeAi(text: string): { ai: AIProvider; complete: ReturnType<typeof vi.fn> } {
  const complete = vi.fn(async () => ({
    text,
    usage: { inputTokens: 10, outputTokens: 5 },
    provider: "fake-ai",
    model: "fake-model-1",
  }));
  return { ai: { complete } as AIProvider, complete };
}

describe("Phase 4 reply classification", () => {
  it("classifies deterministic demo replies in safety order", () => {
    expect(
      classifyDemoReply({ body: "I am not interested, please stop emailing me." })
        .classification,
    ).toBe("unsubscribe");
    expect(
      classifyDemoReply({
        body: "Automatic reply: I am out of the office until Monday.",
      }).classification,
    ).toBe("out_of_office");
    expect(
      classifyDemoReply({ body: "No thanks, this is not a good fit for us." })
        .classification,
    ).toBe("not_interested");
    expect(
      classifyDemoReply({ body: "Please follow up next quarter instead." })
        .classification,
    ).toBe("follow_up_later");
    expect(
      classifyDemoReply({
        body: "Happy to talk. Are you available next week for a call?",
      }).classification,
    ).toBe("meeting_requested");
    expect(
      classifyDemoReply({ body: "Can you send pricing and more details?" })
        .classification,
    ).toBe("needs_more_information");
    expect(classifyDemoReply({ body: "Yes, I am interested." }).classification).toBe(
      "interested",
    );
    expect(classifyDemoReply({ body: "Acknowledged." }).classification).toBe("other");
  });

  it("labels demo output as synthetic and never claims a real model", () => {
    const result = classifyDemoReply({ body: "Interested, please call." });
    expect(result.provider).toBe("demo");
    expect(result.model).toBe("demo-classifier-v1");
    expect(result.isDemo).toBe(true);
    expect(result.source).toBe("demo-keywords");
    expect(result.confidence).toBeGreaterThan(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
  });

  it("validates labels and clamps model confidence", () => {
    for (const label of REPLY_CLASSIFICATIONS) {
      expect(isReplyClassification(label)).toBe(true);
    }
    expect(isReplyClassification("maybe")).toBe(false);
    expect(isReplyClassification(null)).toBe(false);
    expect(clampConfidence(1.4)).toBe(1);
    expect(clampConfidence(-0.2)).toBe(0);
    expect(clampConfidence("0.4567")).toBe(0.457);
    expect(clampConfidence("not-a-number")).toBe(0.5);
  });

  it("parses strict AI JSON and falls back safely", () => {
    expect(
      parseClassificationOutput(
        '{"classification":"interested","confidence":0.91,"rationale":"Said yes"}',
      ),
    ).toEqual({
      classification: "interested",
      confidence: 0.91,
      rationale: "Said yes",
    });
    expect(parseClassificationOutput("not json")).toEqual({
      classification: "other",
      confidence: 0.2,
      rationale: "The model output did not contain a valid classification.",
    });
    expect(
      parseClassificationOutput('{"classification":"unknown","confidence":0.99}'),
    ).toMatchObject({ classification: "other", confidence: 0.2 });
  });

  it("uses a real AI provider only outside demo mode", async () => {
    const fake = fakeAi(
      '{"classification":"meeting_requested","confidence":0.88,"rationale":"Asked for a call"}',
    );
    const result = await classifyReply({
      body: "Can we schedule a call?",
      ai: fake.ai,
      env: productionEnv,
    });
    expect(fake.complete).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      classification: "meeting_requested",
      confidence: 0.88,
      provider: "fake-ai",
      model: "fake-model-1",
      isDemo: false,
      source: "ai:fake-ai",
    });
  });

  it("does not call the model in demo mode", async () => {
    const fake = fakeAi('{"classification":"interested","confidence":1}');
    const result = await classifyReply({
      body: "Interested",
      ai: fake.ai,
      env: { LEADSTAR_DEMO_MODE: "true" },
    });
    expect(fake.complete).not.toHaveBeenCalled();
    expect(result.isDemo).toBe(true);
  });

  it("builds a constrained prompt and maps lead status conservatively", () => {
    const prompt = buildClassificationPrompt({
      body: "Please send pricing.",
      subject: "Re: intro",
      leadName: "Synthetic Lead",
      companyName: "Example Co",
    });
    expect(prompt.system).toContain("Do not infer facts");
    expect(prompt.prompt).toContain("needs_more_information");
    expect(prompt.prompt).toContain("Synthetic Lead");
    expect(shouldDraftReply("meeting_requested")).toBe(true);
    expect(shouldDraftReply("unsubscribe")).toBe(false);
    expect(shouldDraftReply("out_of_office")).toBe(false);
    expect(leadStatusForReply("interested")).toBe("interested");
    expect(leadStatusForReply("not_interested")).toBe("not_interested");
    expect(leadStatusForReply("out_of_office")).toBeNull();
  });
});

describe("Phase 4 human-approved reply drafts", () => {
  it("normalizes reply subjects", () => {
    expect(replySubject("Re: Pricing question")).toBe("Re: Pricing question");
    expect(replySubject("Fwd:   Pricing question ")).toBe("Re: Pricing question");
    expect(replySubject("")).toBe("Re: your message");
    expect(replySubject(null)).toBe("Re: your message");
  });

  it("generates a clearly labelled synthetic demo draft", async () => {
    const fake = fakeAi("unused");
    const draft = await generateReplyDraft({
      classification: "meeting_requested",
      inboundSubject: "Re: intro",
      inboundBody: "Can we book a call?",
      lead: {
        fullName: "Synthetic Tester",
        firstName: "Synthetic",
        companyName: "Example Logistics",
        isDemo: true,
      },
      ai: fake.ai,
      env: { LEADSTAR_DEMO_MODE: "true" },
    });
    expect(fake.complete).not.toHaveBeenCalled();
    expect(draft.isDemo).toBe(true);
    expect(draft.provider).toBe("demo");
    expect(draft.subject).toBe("Re: intro");
    expect(draft.body).toContain("SYNTHETIC DEMO DRAFT");
    expect(draft.body).toContain("Hi Synthetic");
    expect(draft.body).not.toContain("Example Logistics");
  });

  it("parses AI reply output and sanitizes it", () => {
    expect(
      parseReplyOutput('{"subject":" Re: hello\\r\\nworld ","body":"  Line one\\r\\nLine two  "}'),
    ).toEqual({ subject: "Re: hello world", body: "Line one\nLine two" });
    expect(
      parseReplyOutput("Subject: Re: fallback\n\nThanks for the note."),
    ).toEqual({ subject: "Re: fallback", body: "Thanks for the note." });
    expect(parseReplyOutput("No usable output")).toBeNull();
    expect(parseReplyOutput('{"subject":"","body":"text"}')).toBeNull();
  });

  it("uses a real AI provider outside demo mode and rejects unusable output", async () => {
    const fake = fakeAi('{"subject":"Re: your note","body":"Thanks for the reply."}');
    const draft = await generateReplyDraft({
      classification: "interested",
      inboundSubject: "Your note",
      inboundBody: "Sounds good.",
      lead: { fullName: "Synthetic Tester", isDemo: false },
      ai: fake.ai,
      env: productionEnv,
    });
    expect(fake.complete).toHaveBeenCalledOnce();
    expect(draft).toMatchObject({
      subject: "Re: your note",
      body: "Thanks for the reply.",
      provider: "fake-ai",
      model: "fake-model-1",
      isDemo: false,
      source: "ai:fake-ai",
    });

    const bad = fakeAi("I cannot follow the format.");
    await expect(
      generateReplyDraft({
        classification: "interested",
        inboundBody: "Hello",
        lead: { fullName: "Synthetic Tester", isDemo: false },
        ai: bad.ai,
        env: productionEnv,
      }),
    ).rejects.toThrow("usable reply draft");
  });

  it("forbids invented facts in the reply prompt", () => {
    const prompt = buildReplyPrompt({
      classification: "needs_more_information",
      inboundBody: "Send pricing.",
      lead: {
        fullName: "Synthetic Tester",
        companyName: "Example Co",
        isDemo: true,
      },
      instructions: "Be concise",
    });
    expect(prompt.system).toContain("Never invent");
    expect(prompt.system).toContain("Do not promise a meeting time");
    expect(prompt.prompt).toContain("Synthetic Tester");
    expect(prompt.prompt).toContain("Be concise");
  });
});

describe("Phase 4 meeting rules", () => {
  it("validates meeting windows and durations", () => {
    expect(
      meetingWindowError({ startsAt: STARTS_AT, endsAt: ENDS_AT }),
    ).toBeNull();
    expect(
      meetingWindowError({ startsAt: ENDS_AT, endsAt: STARTS_AT }),
    ).toContain("after the start");
    expect(
      meetingWindowError({ startsAt: "not-a-date", endsAt: ENDS_AT }),
    ).toContain("valid dates");
    expect(
      meetingWindowError({
        startsAt: "2026-04-10T10:00:00.000Z",
        endsAt: "2026-04-10T10:05:00.000Z",
      }),
    ).toContain("between 10 and 480");
    expect(meetingDurationMinutes(STARTS_AT, ENDS_AT)).toBe(30);
    expect(meetingDurationMinutes("bad", ENDS_AT)).toBe(0);
  });

  it("only confirms when the provider confirms", () => {
    expect(
      resolveMeetingStatus({ confirmed: true, status: "confirmed" }),
    ).toBe("confirmed");
    expect(
      resolveMeetingStatus({ confirmed: false, status: "confirmed" }),
    ).toBe("proposed");
    expect(
      resolveMeetingStatus({ confirmed: true, status: "pending" }),
    ).toBe("proposed");
    expect(canCancelMeeting("proposed")).toBe(true);
    expect(canCancelMeeting("confirmed")).toBe(true);
    expect(canCancelMeeting("cancelled")).toBe(false);
    expect(canCancelMeeting("completed")).toBe(false);
  });

  it("validates IANA time zones", () => {
    expect(isValidTimeZone("Europe/London")).toBe(true);
    expect(isValidTimeZone("Africa/Lagos")).toBe(true);
    expect(isValidTimeZone("Not/AZone")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
    expect(isValidTimeZone(null)).toBe(false);
  });
});

describe("Phase 4 inbound webhook signatures", () => {
  it("accepts the exact signed body and rejects tampering", () => {
    const secret = "test-inbound-secret";
    const rawBody = JSON.stringify({
      orgId: ORG_ID,
      from: "synthetic@example.com",
      text: "Interested",
    });
    const signature = signWebhookBody(rawBody, secret);

    expect(verifyWebhookSignature(rawBody, signature, secret)).toBe(true);
    expect(verifyWebhookSignature(rawBody, `sha256=${signature}`, secret)).toBe(true);
    expect(verifyWebhookSignature(`${rawBody} `, signature, secret)).toBe(false);
    expect(verifyWebhookSignature(rawBody, "not-a-signature", secret)).toBe(false);
    expect(verifyWebhookSignature(rawBody, signature, "")).toBe(false);
    expect(verifyWebhookSignature("", signature, secret)).toBe(false);
  });
});

describe("Phase 4 API validation", () => {
  it("requires an explicit confirmation for replies, bookings and cancellations", () => {
    expect(replyDraftSendSchema.safeParse({ confirm: true }).success).toBe(true);
    expect(replyDraftSendSchema.safeParse({}).success).toBe(false);
    expect(meetingCancelSchema.safeParse({ confirm: true }).success).toBe(true);
    expect(meetingCancelSchema.safeParse({ confirm: false }).success).toBe(false);
    expect(
      meetingCreateSchema.safeParse({
        leadId: LEAD_ID,
        title: "Discovery call",
        startsAt: STARTS_AT,
        endsAt: ENDS_AT,
        confirm: true,
      }).success,
    ).toBe(true);
    expect(
      meetingCreateSchema.safeParse({
        leadId: LEAD_ID,
        title: "Discovery call",
        startsAt: STARTS_AT,
        endsAt: ENDS_AT,
        confirm: false,
      }).success,
    ).toBe(false);
  });

  it("requires a lead or conversation target and valid availability bounds", () => {
    expect(
      meetingAvailabilitySchema.safeParse({
        leadId: LEAD_ID,
        from: STARTS_AT,
        to: ENDS_AT,
        durationMinutes: 30,
      }).success,
    ).toBe(true);
    expect(
      meetingAvailabilitySchema.safeParse({
        from: STARTS_AT,
        to: ENDS_AT,
        durationMinutes: 30,
      }).success,
    ).toBe(false);
    expect(
      meetingAvailabilitySchema.safeParse({
        conversationId: CONVERSATION_ID,
        from: STARTS_AT,
        to: ENDS_AT,
        durationMinutes: 5,
      }).success,
    ).toBe(false);
  });

  it("validates reply edits, simulations and inbound payloads", () => {
    expect(
      replyDraftUpdateSchema.safeParse({ body: "Reviewed text", status: "approved" })
        .success,
    ).toBe(true);
    expect(replyDraftUpdateSchema.safeParse({ status: "sent" }).success).toBe(false);
    expect(
      inboundSimulateSchema.safeParse({ body: "Interested" }).success,
    ).toBe(false);
    expect(
      inboundSimulateSchema.safeParse({ leadId: LEAD_ID, body: "Interested" })
        .success,
    ).toBe(true);
    expect(
      emailInboundWebhookSchema.safeParse({
        orgId: ORG_ID,
        from: "synthetic@example.com",
        text: "Please send pricing.",
      }).success,
    ).toBe(true);
    expect(
      emailInboundWebhookSchema.safeParse({
        orgId: ORG_ID,
        from: "not-an-email",
        text: "Hello",
      }).success,
    ).toBe(false);
  });
});
