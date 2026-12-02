import type {
  PaymentInitializeInput,
  PaymentInitializeResult,
  PaymentProvider,
  PaymentVerificationResult,
  PaymentWebhookResult,
} from "../types";
import { DEMO_PROVIDER, DEMO_TIMESTAMP, stableHash } from "./data";

/**
 * Demo payments never issue a real checkout or assert that money moved.
 * Webhook events are synthetic and always pending.
 */
export class DemoPaymentProvider implements PaymentProvider {
  async initialize(
    input: PaymentInitializeInput,
  ): Promise<PaymentInitializeResult> {
    const accessCode = `demo_access_${stableHash(`${input.orgId}:${input.reference}`)}`;
    return {
      authorizationUrl: `https://checkout.example/demo/${accessCode}`,
      reference: input.reference,
      accessCode,
      provider: DEMO_PROVIDER,
      isDemo: true,
    };
  }

  async verify(input: {
    orgId: string;
    reference: string;
  }): Promise<PaymentVerificationResult> {
    return {
      reference: input.reference,
      status: "pending",
      amount: 0,
      currency: "USD",
      paidAt: null,
      provider: DEMO_PROVIDER,
      isDemo: true,
    };
  }

  async verifyWebhook(
    rawBody: string | Buffer,
    signature: string | string[] | undefined,
  ): Promise<PaymentWebhookResult> {
    const value = Array.isArray(signature) ? signature[0] : signature;
    if (!value || value.trim().length === 0) {
      throw new Error("Demo payment webhook signature is required");
    }
    let event: Record<string, unknown> = {};
    try {
      const parsed: unknown = JSON.parse(
        typeof rawBody === "string" ? rawBody : rawBody.toString("utf8"),
      );
      if (parsed && typeof parsed === "object") {
        event = parsed as Record<string, unknown>;
      }
    } catch {
      // Synthetic webhook parsing failures stay synthetic and never expose secrets.
    }
    const data =
      event.data && typeof event.data === "object"
        ? (event.data as Record<string, unknown>)
        : {};
    return {
      event: typeof event.event === "string" ? event.event : "demo.payment.pending",
      reference:
        typeof data.reference === "string"
          ? data.reference
          : `demo_ref_${stableHash(String(rawBody))}`,
      status: "pending",
      amount: 0,
      currency: "USD",
      paidAt: null,
      provider: DEMO_PROVIDER,
      isDemo: true,
      verified: true,
    };
  }
}

export const DEMO_PAYMENT_TIMESTAMP = DEMO_TIMESTAMP;
