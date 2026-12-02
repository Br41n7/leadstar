import { createHmac, timingSafeEqual } from "node:crypto";
import { ProviderNotConfiguredError } from "../errors";
import type {
  FetchLike,
  PaymentInitializeInput,
  PaymentInitializeResult,
  PaymentProvider,
  PaymentStatus,
  PaymentVerificationResult,
  PaymentWebhookResult,
} from "../types";

export type PaystackOptions = {
  secretKey?: string;
  webhookSecret?: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
};

type PaystackEnvelope<T> = {
  status?: boolean;
  message?: string;
  data?: T;
};

type PaystackTransaction = {
  reference?: string;
  status?: string;
  amount?: number;
  currency?: string;
  paid_at?: string | null;
  authorization_url?: string;
  access_code?: string;
};

/**
 * Constant-time comparison of a Paystack HMAC SHA512 webhook signature.
 * Accepts both the raw hex digest and the `sha512=` prefixed header form.
 */
export function verifyPaystackSignature(
  rawBody: string | Buffer,
  signature: string | string[] | undefined,
  secret: string,
): boolean {
  if (!secret) return false;
  const header = Array.isArray(signature) ? signature[0] : signature;
  if (!header || typeof header !== "string") return false;
  const supplied = header.startsWith("sha512=") ? header.slice(7) : header;
  if (!/^[a-f0-9]{128}$/i.test(supplied)) return false;

  const expected = createHmac("sha512", secret).update(rawBody).digest("hex");
  const expectedBuffer = Buffer.from(expected, "utf8");
  const suppliedBuffer = Buffer.from(supplied.toLowerCase(), "utf8");
  if (expectedBuffer.length !== suppliedBuffer.length) return false;
  return timingSafeEqual(expectedBuffer, suppliedBuffer);
}

function mapStatus(status: string | undefined): PaymentStatus {
  switch ((status ?? "").toLowerCase()) {
    case "success":
      return "success";
    case "failed":
      return "failed";
    case "reversed":
      return "reversed";
    default:
      return "pending";
  }
}

/** Real Paystack adapter. Secrets are only ever used on the server. */
export class PaystackProvider implements PaymentProvider {
  private readonly secretKey: string;
  private readonly webhookSecret: string;
  private readonly baseUrl: string;
  private readonly fetchFn: FetchLike;

  constructor(options: PaystackOptions = {}) {
    this.secretKey = options.secretKey ?? process.env.PAYSTACK_SECRET_KEY ?? "";
    this.webhookSecret =
      options.webhookSecret ?? process.env.PAYSTACK_WEBHOOK_SECRET ?? "";
    this.baseUrl = (options.baseUrl ?? "https://api.paystack.co").replace(/\/+$/, "");
    this.fetchFn = options.fetchImpl ?? globalThis.fetch;
  }

  private requireSecret(): string {
    if (!this.secretKey) {
      throw new ProviderNotConfiguredError(
        "paystack",
        "PAYSTACK_SECRET_KEY is not configured",
      );
    }
    return this.secretKey;
  }

  async initialize(
    input: PaymentInitializeInput,
  ): Promise<PaymentInitializeResult> {
    const secretKey = this.requireSecret();
    const response = await this.fetchFn(`${this.baseUrl}/transaction/initialize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: input.email,
        amount: Math.round(input.amount * 100), // Paystack expects the subunit.
        currency: input.currency,
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: { ...input.metadata, orgId: input.orgId },
      }),
    });
    if (!response.ok) {
      throw new Error(`Paystack initialize failed with status ${response.status}`);
    }
    const payload = (await response.json()) as PaystackEnvelope<PaystackTransaction>;
    const data = payload.data ?? {};
    if (!data.authorization_url) {
      throw new Error("Paystack initialize response did not include an authorization URL");
    }
    return {
      authorizationUrl: data.authorization_url,
      reference: data.reference ?? input.reference,
      accessCode: data.access_code ?? null,
      provider: "paystack",
      isDemo: false,
    };
  }

  async verify(input: {
    orgId: string;
    reference: string;
  }): Promise<PaymentVerificationResult> {
    const secretKey = this.requireSecret();
    const url = `${this.baseUrl}/transaction/verify/${encodeURIComponent(input.reference)}`;
    const response = await this.fetchFn(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    if (!response.ok) {
      throw new Error(`Paystack verify failed with status ${response.status}`);
    }
    const payload = (await response.json()) as PaystackEnvelope<PaystackTransaction>;
    const data = payload.data ?? {};
    return {
      reference: data.reference ?? input.reference,
      status: mapStatus(data.status),
      amount: (data.amount ?? 0) / 100,
      currency: data.currency ?? "NGN",
      paidAt: data.paid_at ?? null,
      provider: "paystack",
      isDemo: false,
    };
  }

  async verifyWebhook(
    rawBody: string | Buffer,
    signature: string | string[] | undefined,
  ): Promise<PaymentWebhookResult> {
    const secret = this.webhookSecret || this.requireSecret();
    if (!verifyPaystackSignature(rawBody, signature, secret)) {
      throw new Error("Invalid Paystack webhook signature");
    }

    let parsed: Record<string, unknown>;
    try {
      const value: unknown = JSON.parse(
        typeof rawBody === "string" ? rawBody : rawBody.toString("utf8"),
      );
      if (!value || typeof value !== "object") throw new Error("Invalid payload");
      parsed = value as Record<string, unknown>;
    } catch {
      throw new Error("Invalid Paystack webhook payload");
    }

    const data =
      parsed.data && typeof parsed.data === "object"
        ? (parsed.data as PaystackTransaction)
        : {};

    return {
      event: typeof parsed.event === "string" ? parsed.event : "unknown",
      reference: data.reference ?? "",
      status: mapStatus(data.status),
      amount: (data.amount ?? 0) / 100,
      currency: data.currency ?? "NGN",
      paidAt: data.paid_at ?? null,
      provider: "paystack",
      isDemo: false,
      verified: true,
    };
  }
}
