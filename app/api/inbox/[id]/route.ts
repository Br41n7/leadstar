import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { conversationStatusUpdateSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("inbox:reply");
    const input = conversationStatusUpdateSchema.parse(await readJson(request));

    const { data: conversation, error } = await supabase
      .from("conversations")
      .select("id, status")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!conversation) return jsonError("Conversation not found", 404);

    const { data: updated, error: updateError } = await supabase
      .from("conversations")
      .update({ status: input.status })
      .eq("id", id)
      .eq("org_id", orgId)
      .select("id, status")
      .single();
    if (updateError) throw new Error(updateError.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "conversation.status_changed",
      entityType: "conversation",
      entityId: id,
      metadata: { from: conversation.status, to: input.status },
    });

    return NextResponse.json({ conversation: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
