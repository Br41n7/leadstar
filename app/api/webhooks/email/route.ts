import { NextResponse } from "next/server";
import { jsonError, jsonOk } from "@/lib/http";
import { enqueueTrackedJob } from "@/lib/jobs/tracking";
import { recordAudit } from "@/lib/phase2/audit";
import { findLeadByEmail, recordInboundMessage } from "@/lib/phase4/ingest";
import { verifyWebhookSignature } from "@/lib/phase4/webhook";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailInboundWebhookSchema } from "@/lib/validation";

const SIGNATURE_HEADER = "x-leadstar-signature";

/**
 * Normalized inbound email webhook.
 *
 * A real provider adapter (or a provider-side function) posts a normalized
 * inbound event signed with HMAC-SHA256 of the raw body. The route matches an
 * existing lead by email, stores the reply, and queues classification. It never
 * creates leads, sends mail, or trusts an unsigned body.
 */
export async function POST(request: Request) {
  const secret = process.env.EMAIL_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return jsonError("Inbound webhook is not configured", 503);
  }

  const rawBody = await request.text();
  const signature = request.headers.get(SIGNATURE_HEADER);
  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    return jsonError("Invalid webhook signature", 401);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const parsed = emailInboundWebhookSchema.safeParse(payload);
  if (!parsed.success) {
    return jsonError("Invalid webhook payload", 400, parsed.error.issues);
  }
  const input = parsed.data;

  try {
    const db = createAdminClient();
    const lead = await findLeadByEmail(db, input.orgId, input.from);
    if (!lead) {
      return jsonOk({ status: "ignored", reason: "no matching lead" }, 202);
    }

    const inbound = await recordInboundMessage(db, {
      orgId: input.orgId,
      leadId: lead.id,
      subject: input.subject ?? null,
      body: input.text,
      provider: input.provider ?? "email-webhook",
      providerMessageId: input.providerMessageId ?? null,
      isDemo: Boolean(lead.is_demo),
    });

    if (inbound.duplicate) {
      return jsonOk(
        {
          status: "duplicate",
          conversationId: inbound.conversationId,
          messageId: inbound.messageId,
        },
        202,
      );
    }

    const { jobId } = await enqueueTrackedJob({
      supabase: db,
      orgId: input.orgId,
      type: "reply_classification",
      payload: { messageId: inbound.messageId },
      idempotencyKey: `reply_classification:${inbound.messageId}`,
    });

    await recordAudit(db, {
      orgId: input.orgId,
      actorUserId: null,
      action: "reply.inbound_received",
      entityType: "conversation_message",
      entityId: inbound.messageId,
      metadata: {
        conversationId: inbound.conversationId,
        provider: input.provider ?? "email-webhook",
        jobId,
      },
    });

    return jsonOk(
      {
        status: "accepted",
        conversationId: inbound.conversationId,
        messageId: inbound.messageId,
        jobId,
      },
      202,
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        scope: "webhook",
        message: "inbound_email_failed",
        error: error instanceof Error ? error.message : "Unknown error",
      }),
    );
    return jsonError("Could not process the inbound email", 500);
  }
}
