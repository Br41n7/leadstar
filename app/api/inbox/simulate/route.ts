import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { recordInboundMessage } from "@/lib/phase4/ingest";
import { isDemoProviderMode } from "@/lib/providers";
import { enqueueTrackedJob } from "@/lib/jobs/tracking";
import { inboundSimulateSchema } from "@/lib/validation";

/**
 * Demo-only inbound reply simulation. It stores a clearly labelled synthetic
 * message for a demo lead and queues classification. It never contacts a real
 * mailbox and refuses to run outside demo provider mode.
 */
export async function POST(request: Request) {
  try {
    const { user, supabase, orgId } = await getAuthContext("inbox:classify");
    if (!isDemoProviderMode()) {
      return jsonError("Inbound simulation is only available in demo mode", 403);
    }

    const input = inboundSimulateSchema.parse(await readJson(request));

    let conversationId = input.conversationId ?? null;
    let leadId = input.leadId ?? null;

    if (conversationId) {
      const { data: conversation, error } = await supabase
        .from("conversations")
        .select("id, lead_id")
        .eq("id", conversationId)
        .eq("org_id", orgId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!conversation) return jsonError("Conversation not found", 404);
      if (leadId && leadId !== conversation.lead_id) {
        return jsonError("Conversation does not belong to that lead", 400);
      }
      leadId = conversation.lead_id as string;
    }

    if (!leadId) return jsonError("Choose a conversation or a lead", 400);

    const { data: lead, error: leadError } = await supabase
      .from("leads")
      .select("id, is_demo, full_name")
      .eq("id", leadId)
      .eq("org_id", orgId)
      .maybeSingle();
    if (leadError) throw new Error(leadError.message);
    if (!lead) return jsonError("Lead not found", 404);
    if (!lead.is_demo) {
      return jsonError(
        "Demo simulation is limited to demo leads. Use the signed inbound webhook for real replies.",
        400,
      );
    }

    const inbound = await recordInboundMessage(supabase, {
      orgId,
      conversationId,
      leadId,
      subject: input.subject ?? null,
      body: input.body,
      provider: "demo",
      isDemo: true,
    });

    const { jobId, duplicate } = await enqueueTrackedJob({
      supabase,
      orgId,
      type: "reply_classification",
      payload: { messageId: inbound.messageId, createdBy: user.id },
      idempotencyKey: `reply_classification:${inbound.messageId}`,
    });

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "reply.inbound_simulated",
      entityType: "conversation_message",
      entityId: inbound.messageId,
      metadata: {
        conversationId: inbound.conversationId,
        isDemo: true,
        jobId,
      },
    });

    return NextResponse.json(
      {
        conversationId: inbound.conversationId,
        messageId: inbound.messageId,
        jobId,
        duplicate,
        isDemo: true,
      },
      { status: 202 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
