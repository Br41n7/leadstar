import { NextResponse } from "next/server";
import { appUrl } from "@/lib/env";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { appendUnsubscribeFooter } from "@/lib/phase3/outreach";
import {
  buildUnsubscribeUrl,
  emailDomain,
  escapeLikePattern,
  findSuppression,
  getUnsubscribeSecret,
  normalizeEmail,
  type SuppressionEntry,
} from "@/lib/phase3/suppression";
import { replySubject } from "@/lib/phase4/replies";
import { getProvider } from "@/lib/providers";
import { createAdminClient } from "@/lib/supabase/admin";
import { replyDraftSendSchema } from "@/lib/validation";

/**
 * Sends a human-approved reply. A draft must be in the `approved` state and the
 * caller must pass `confirm: true`. The row is claimed atomically before the
 * provider call so a double click cannot send twice.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("inbox:reply");
    replyDraftSendSchema.parse(await readJson(request));

    const { data: draft, error } = await supabase
      .from("reply_drafts")
      .select(
        "id, conversation_id, subject, body, status, approved_at, is_demo",
      )
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!draft) return jsonError("Reply draft not found", 404);
    if (draft.status !== "approved" || !draft.approved_at) {
      return jsonError("Approve the reply draft before sending it", 400);
    }

    const { data: conversation, error: conversationError } = await supabase
      .from("conversations")
      .select("id, lead_id, subject, status")
      .eq("id", draft.conversation_id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (conversationError) throw new Error(conversationError.message);
    if (!conversation) return jsonError("Conversation not found", 404);

    const { data: lead, error: leadError } = await supabase
      .from("leads")
      .select("id, business_email, status, is_demo, full_name")
      .eq("id", conversation.lead_id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (leadError) throw new Error(leadError.message);
    if (!lead) return jsonError("Lead not found", 404);

    const email = normalizeEmail(lead.business_email);
    if (!email) return jsonError("This lead has no email address", 400);
    if (lead.status === "unsubscribed") {
      await supabase
        .from("reply_drafts")
        .update({ status: "cancelled" })
        .eq("id", id)
        .eq("org_id", orgId);
      return jsonError("This lead has opted out and cannot receive replies", 400);
    }

    const domain = emailDomain(email);
    const [{ data: emailRows }, { data: domainRows }, { data: unsubRows }] =
      await Promise.all([
        supabase
          .from("suppression_lists")
          .select("email, domain, reason")
          .eq("org_id", orgId)
          .ilike("email", escapeLikePattern(email))
          .limit(20),
        domain
          ? supabase
              .from("suppression_lists")
              .select("email, domain, reason")
              .eq("org_id", orgId)
              .ilike("domain", escapeLikePattern(domain))
              .limit(20)
          : Promise.resolve({ data: [], error: null }),
        supabase
          .from("unsubscribe_records")
          .select("email, reason")
          .eq("org_id", orgId)
          .ilike("email", escapeLikePattern(email))
          .limit(1),
      ]);

    const entries: SuppressionEntry[] = [
      ...((emailRows ?? []) as SuppressionEntry[]),
      ...((domainRows ?? []) as SuppressionEntry[]),
      ...((unsubRows ?? []) as Array<{ email: string; reason: string | null }>).map(
        (row) => ({ email: row.email, reason: row.reason ?? "unsubscribe" }),
      ),
    ];
    if (findSuppression(email, entries)) {
      await supabase
        .from("reply_drafts")
        .update({ status: "cancelled" })
        .eq("id", id)
        .eq("org_id", orgId);
      return jsonError("This recipient is suppressed or unsubscribed", 400);
    }

    const { data: claimed, error: claimError } = await supabase
      .from("reply_drafts")
      .update({ status: "sending" })
      .eq("id", id)
      .eq("org_id", orgId)
      .eq("status", "approved")
      .select("id")
      .maybeSingle();
    if (claimError) throw new Error(claimError.message);
    if (!claimed) return jsonError("This reply is already being sent", 409);

    const body = appendUnsubscribeFooter(
      String(draft.body ?? ""),
      buildUnsubscribeUrl({
        appUrl,
        orgId,
        email,
        secret: getUnsubscribeSecret(),
      }),
      Boolean(draft.is_demo || lead.is_demo),
    );

    try {
      const provider = getProvider("email");
      const result = await provider.send({
        orgId,
        to: email,
        subject: String(draft.subject ?? "") || replySubject(conversation.subject as string | null),
        text: body,
        from: process.env.EMAIL_FROM_ADDRESS || undefined,
        replyTo: process.env.EMAIL_REPLY_TO || undefined,
        idempotencyKey: `reply:${id}`,
        metadata: {
          conversationId: String(conversation.id),
          replyDraftId: id,
        },
      });

      const sentAt = new Date().toISOString();
      const { data: message, error: messageError } = await supabase
        .from("conversation_messages")
        .insert({
          org_id: orgId,
          conversation_id: conversation.id,
          direction: "outbound",
          body,
          provider: result.provider,
          provider_message_id: result.messageId,
          sent_by: user.id,
          sent_at: sentAt,
          is_demo: result.isDemo,
        })
        .select("id")
        .single();
      if (messageError) throw new Error(messageError.message);

      const { error: updateError } = await supabase
        .from("reply_drafts")
        .update({
          status: "sent",
          sent_message_id: message.id,
          subject:
            String(draft.subject ?? "") ||
            replySubject(conversation.subject as string | null),
        })
        .eq("id", id)
        .eq("org_id", orgId);
      if (updateError) throw new Error(updateError.message);

      await supabase
        .from("conversations")
        .update({ last_message_at: sentAt, status: "open" })
        .eq("id", conversation.id)
        .eq("org_id", orgId);

      await recordAudit(supabase, {
        orgId,
        actorUserId: user.id,
        action: "reply.sent",
        entityType: "reply_draft",
        entityId: id,
        metadata: {
          conversationId: conversation.id,
          provider: result.provider,
          providerMessageId: result.messageId,
          isDemo: result.isDemo,
        },
      });

      try {
        await createAdminClient().from("provider_usage").insert({
          org_id: orgId,
          provider: result.provider,
          operation: "reply_send",
          units: 1,
          unit: "message",
          cost_amount: 0,
          success: true,
          metadata: { replyDraftId: id, isDemo: result.isDemo },
        });
      } catch {
        // Usage accounting is best-effort and never blocks a sent reply.
      }

      return NextResponse.json({
        messageId: result.messageId,
        provider: result.provider,
        isDemo: result.isDemo,
        status: "sent",
      });
    } catch (sendError) {
      await supabase
        .from("reply_drafts")
        .update({ status: "approved" })
        .eq("id", id)
        .eq("org_id", orgId);
      throw sendError;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
