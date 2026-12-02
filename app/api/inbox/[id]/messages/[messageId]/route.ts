import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { messageClassificationUpdateSchema } from "@/lib/validation";

/**
 * Human correction for an inbound classification. The message body is never
 * editable here; only the label, source, and timestamp change.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; messageId: string }> },
) {
  try {
    const { id, messageId } = await params;
    const { user, supabase, orgId } = await getAuthContext("inbox:classify");
    const input = messageClassificationUpdateSchema.parse(await readJson(request));

    const { data: message, error } = await supabase
      .from("conversation_messages")
      .select("id, conversation_id, direction")
      .eq("id", messageId)
      .eq("conversation_id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!message) return jsonError("Message not found", 404);
    if (message.direction !== "inbound") {
      return jsonError("Only inbound messages can be classified", 400);
    }

    const { data: updated, error: updateError } = await supabase
      .from("conversation_messages")
      .update({
        classification: input.classification,
        classification_confidence: 1,
        classification_source: "manual",
        classified_at: new Date().toISOString(),
      })
      .eq("id", messageId)
      .eq("org_id", orgId)
      .select("id, classification, classification_confidence, classification_source")
      .single();
    if (updateError) throw new Error(updateError.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "reply.classification_corrected",
      entityType: "conversation_message",
      entityId: messageId,
      metadata: { classification: input.classification },
    });

    return NextResponse.json({ message: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
