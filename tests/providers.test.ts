import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  DemoAiProvider,
  DemoCalendarProvider,
  DemoEmailProvider,
  DemoProspectDataProvider,
  demoEmailOutbox,
  resetDemoOutbox,
} from "../lib/providers/demo";
import {
  getAiProvider,
  getProvider,
  ProviderNotConfiguredError,
} from "../lib/providers";
import {
  PaystackProvider,
  verifyPaystackSignature,
} from "../lib/providers/payments/paystack";
import type { FetchLike } from "../lib/providers/types";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function requestUrl(input: Parameters<FetchLike>[0]): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

describe("demo providers", () => {
  it("labels every synthetic company and contact with source and isDemo", async () => {
    const provider = new DemoProspectDataProvider();
    const companies = await provider.searchCompanies({ orgId: "org_demo" });
    const contacts = await provider.searchDecisionMakers({ orgId: "org_demo" });

    expect(companies.isDemo).toBe(true);
    expect(companies.provider).toBe("demo");
    expect(companies.items.length).toBeGreaterThan(0);
    expect(contacts.isDemo).toBe(true);
    expect(contacts.items.length).toBeGreaterThan(0);

    for (const company of companies.items) {
      expect(company.isDemo).toBe(true);
      expect(company.source).toBe("demo-synthetic");
      expect(company.domain.endsWith(".example")).toBe(true);
    }
    for (const contact of contacts.items) {
      expect(contact.isDemo).toBe(true);
      expect(contact.source).toBe("demo-synthetic");
      expect(contact.email ?? "").toMatch(/@[a-z0-9-]+\.example$/i);
      expect(contact.linkedInUrl ?? "").toContain(".example");
    }
  });

  it("returns deterministic, structured AI output without prospect facts", async () => {
    const provider = new DemoAiProvider();
    const first = await provider.complete({
      prompt: "Generate an ICP as JSON for logistics",
      json: true,
    });
    const second = await provider.complete({
      prompt: "Generate an ICP as JSON for logistics",
      json: true,
    });

    expect(first).toEqual(second);
    expect(first.provider).toBe("demo");
    expect(first.usage.inputTokens).toBeGreaterThan(0);
    expect(first.usage.outputTokens).toBeGreaterThan(0);
    expect(() => JSON.parse(first.text)).not.toThrow();
    expect(first.text).toContain("demo-synthetic");
    expect(first.text).not.toMatch(/real (person|company)/i);
  });

  it("requires explicit confirmation and never confirms demo bookings", async () => {
    const calendar = new DemoCalendarProvider();
    const availability = await calendar.getAvailability({
      orgId: "org_demo",
      participants: [],
      from: "2020-01-02T00:00:00.000Z",
      to: "2020-01-03T00:00:00.000Z",
    });
    expect(availability.slots.length).toBeGreaterThan(0);
    for (const slot of availability.slots) {
      expect(slot.isDemo).toBe(true);
      expect(slot.source).toBe("demo-synthetic");
    }

    await expect(
      calendar.createEvent({
        orgId: "org_demo",
        confirm: false,
        title: "Demo meeting",
        start: "2020-01-02T10:00:00.000Z",
        end: "2020-01-02T10:30:00.000Z",
        participants: [],
      }),
    ).rejects.toThrow(/confirmation/i);

    const event = await calendar.createEvent({
      orgId: "org_demo",
      confirm: true,
      title: "Demo meeting",
      start: "2020-01-02T10:00:00.000Z",
      end: "2020-01-02T10:30:00.000Z",
      participants: [],
    });
    expect(event.confirmed).toBe(false);
    expect(event.status).toBe("pending");
    expect(event.isDemo).toBe(true);
  });
});

describe("AI provider resolution", () => {
  it("uses the configured fallback only after the primary fails", async () => {
    const calls: string[] = [];
    const fetchImpl: FetchLike = async (input) => {
      const url = requestUrl(input);
      calls.push(url);
      if (url.includes("api.openai.com")) {
        return jsonResponse({ error: "primary unavailable" }, 500);
      }
      return jsonResponse({
        candidates: [{ content: { parts: [{ text: "fallback-ok" }] } }],
        usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 3 },
      });
    };

    const provider = getAiProvider({
      env: {
        LEADSTAR_AI_PROVIDER: "openai",
        LEADSTAR_AI_FALLBACK_PROVIDER: "gemini",
        LEADSTAR_AI_MODEL: "stub-model",
        OPENAI_API_KEY: "test-openai-key",
        GEMINI_API_KEY: "test-gemini-key",
      },
      fetchImpl,
    });
    const result = await provider.complete({ prompt: "hello" });

    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("api.openai.com");
    expect(calls[1]).toContain("generativelanguage.googleapis.com");
    expect(result.provider).toBe("gemini");
    expect(result.text).toBe("fallback-ok");
    expect(result.usage).toEqual({ inputTokens: 5, outputTokens: 3 });
  });

  it("uses the demo adapter when no provider key is configured", async () => {
    const provider = getAiProvider({
      env: {
        LEADSTAR_AI_PROVIDER: "openai",
        LEADSTAR_AI_FALLBACK_PROVIDER: "gemini",
      },
    });
    const result = await provider.complete({ prompt: "no keys available" });
    expect(result.provider).toBe("demo");
  });
});

describe("Paystack webhook verification", () => {
  const secret = "test_webhook_secret_12345";
  const rawBody =
    '{"event":"charge.success","data":{"reference":"demo_ref_1","status":"success","amount":1000,"currency":"NGN"}}';

  it("accepts a correctly signed body with a known secret", async () => {
    const signature = createHmac("sha512", secret).update(rawBody).digest("hex");
    expect(verifyPaystackSignature(rawBody, signature, secret)).toBe(true);
    expect(verifyPaystackSignature(rawBody, `sha512=${signature}`, secret)).toBe(true);

    const provider = new PaystackProvider({
      secretKey: "unused-test-secret",
      webhookSecret: secret,
    });
    const result = await provider.verifyWebhook(rawBody, signature);
    expect(result.verified).toBe(true);
    expect(result.status).toBe("success");
    expect(result.reference).toBe("demo_ref_1");
    expect(result.provider).toBe("paystack");
    expect(result.isDemo).toBe(false);
  });

  it("rejects tampered bodies and invalid signatures", async () => {
    const signature = createHmac("sha512", secret).update(rawBody).digest("hex");
    expect(verifyPaystackSignature(`${rawBody} `, signature, secret)).toBe(false);
    expect(verifyPaystackSignature(rawBody, "deadbeef", secret)).toBe(false);
    expect(verifyPaystackSignature(rawBody, undefined, secret)).toBe(false);

    const provider = new PaystackProvider({
      secretKey: "unused-test-secret",
      webhookSecret: secret,
    });
    await expect(provider.verifyWebhook(rawBody, "invalid")).rejects.toThrow(
      /signature/i,
    );
  });
});

describe("demo email outbox", () => {
  beforeEach(() => {
    resetDemoOutbox();
  });

  it("records messages with demo ids and never reports inbox placement", async () => {
    const provider = new DemoEmailProvider();
    const sent = await provider.send({
      orgId: "org_demo",
      to: "synthetic.contact.a@aster-logistics.example",
      subject: "Demo outreach",
      text: "Synthetic demo body",
    });
    const scheduled = await provider.schedule({
      orgId: "org_demo",
      to: "placeholder.person.c@cedarloom.example",
      subject: "Demo follow-up",
      text: "Synthetic demo body",
      scheduledAt: "2020-01-02T10:00:00.000Z",
    });

    expect(sent.messageId).toMatch(/^demo_/);
    expect(scheduled.messageId).toMatch(/^demo_/);
    expect(demoEmailOutbox).toHaveLength(2);
    for (const message of demoEmailOutbox) {
      expect(message.isDemo).toBe(true);
      expect(message.provider).toBe("demo");
      expect(message.to).toMatch(/@[a-z0-9-]+\.example$/i);
    }

    const status = await provider.getDeliveryStatus({
      orgId: "org_demo",
      messageId: sent.messageId,
    });
    expect(["queued", "scheduled", "unknown"]).toContain(status.status);
    expect(status.isDemo).toBe(true);

    const bounces = await provider.getBounceEvents({ orgId: "org_demo" });
    const complaints = await provider.getComplaintEvents({ orgId: "org_demo" });
    expect(bounces.items).toEqual([]);
    expect(complaints.items).toEqual([]);
    expect(bounces.isDemo).toBe(true);
    expect(complaints.isDemo).toBe(true);
  });
});

describe("provider registry", () => {
  it("refuses real payments without a secret instead of returning fake status", () => {
    expect(() =>
      getProvider("payment", {
        env: { NODE_ENV: "production", LEADSTAR_DEMO_MODE: "false" },
      }),
    ).toThrow(ProviderNotConfiguredError);
  });

  it("returns demo adapters in demo mode", async () => {
    const email = getProvider("email", {
      env: { LEADSTAR_DEMO_MODE: "true", NODE_ENV: "production" },
    });
    const result = await email.send({
      orgId: "org_demo",
      to: "synthetic.contact.a@aster-logistics.example",
      subject: "Demo",
    });
    expect(result.isDemo).toBe(true);
    expect(result.messageId).toMatch(/^demo_/);
  });
});
