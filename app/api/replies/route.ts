import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { enqueueTrackedJob, hashJobPayload } from "@/lib/jobs/tracking";
import { replyDraftCreateSchema } from "@/lib/validation";

/**
 * Requests an AI reply draft. The draft is stored for review and is never sent
 * by this route.
 */
export async function POST(request: Request) {
  try {
    const { user, supabase, orgId } = await getAuthContext("inbox:reply");
    const input = replyDraftCreateSchema.parse(await readJson(request));

    const { data: conversation, error } = await supabase
      .from("conversations")
      .select("id, lead_id")
      .eq("id", input.conversationId)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!conversation) return jsonError("Conversation not found", 404);

    if (input.sourceMessageId) {
      const { data: source, error: sourceError } = await supabase
        .from("conversation_messages")
        .select("id, conversation_id, direction")
        .eq("id", input.sourceMessageId)
        .eq("org_id", orgId)
        .maybeSingle();
      if (sourceError) throw new Error(sourceError.message);
      if (!source) return jsonError("Source message not found", 404);
      if (source.conversation_id !== input.conversationId) {
        return jsonError("Source message does not belong to this conversation", 400);
      }
      if (source.direction !== "inbound") {
        return jsonError("Only inbound messages can be used as a reply source", 400);
      }
    }

    const payload = {
      conversationId: input.conversationId,
      sourceMessageId: input.sourceMessageId ?? null,
      instructions: input.instructions ?? null,
      createdBy: user.id,
    };

    const { jobId, duplicate } = await enqueueTrackedJob({
      supabase,
      orgId,
      type: "reply_processing",
      payload,
      idempotencyKey: `reply_processing:${input.conversationId}:${input.sourceMessageId ?? "latest"}:${hashJobPayload(payload)}`,
    });

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "reply.draft_requested",
      entityType: "conversation",
      entityId: input.conversationId,
      metadata: { jobId, sourceMessageId: input.sourceMessageId ?? null },
    });

    return NextResponse.json({ jobId, duplicate }, { status: 202 });
  } catch (error) {
    return handleApiError(error);
  }
}
