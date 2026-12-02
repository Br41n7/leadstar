import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * HMAC-SHA256 signature for the normalized inbound email webhook. The route
 * rejects requests before parsing the body when the secret or signature is
 * missing or invalid.
 */
export function signWebhookBody(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

export function verifyWebhookSignature(
  rawBody: string,
  signature: string | null | undefined,
  secret: string | null | undefined,
): boolean {
  if (!rawBody || !signature || !secret) return false;
  const provided = signature.trim().replace(/^sha256=/i, "").toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(provided)) return false;

  const expected = signWebhookBody(rawBody, secret);
  const providedBuffer = Buffer.from(provided, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  if (providedBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(providedBuffer, expectedBuffer);
}
