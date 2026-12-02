import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { sanitizeBody, sanitizeSubject } from "@/lib/phase3/outreach";
import { replyDraftUpdateSchema } from "@/lib/validation";

const EDITABLE_STATUSES = ["draft", "approved", "rejected"] as const;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("inbox:reply");
    const input = replyDraftUpdateSchema.parse(await readJson(request));

    const { data: draft, error } = await supabase
      .from("reply_drafts")
      .select("id, subject, body, status")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!draft) return jsonError("Reply draft not found", 404);
    if (!EDITABLE_STATUSES.includes(draft.status as (typeof EDITABLE_STATUSES)[number])) {
      return jsonError("This reply draft can no longer be edited", 400);
    }

    const patch: Record<string, unknown> = {};
    if (input.subject !== undefined) patch.subject = sanitizeSubject(input.subject);
    if (input.body !== undefined) patch.body = sanitizeBody(input.body);
    const contentChanged = input.subject !== undefined || input.body !== undefined;

    let nextStatus = input.status;
    if (!nextStatus && contentChanged) nextStatus = "draft";
    if (nextStatus) {
      patch.status = nextStatus;
      if (nextStatus === "approved") {
        patch.approved_by = user.id;
        patch.approved_at = new Date().toISOString();
      } else {
        patch.approved_by = null;
        patch.approved_at = null;
      }
    }
    if (!Object.keys(patch).length) return jsonError("No changes supplied", 400);

    const { data: updated, error: updateError } = await supabase
      .from("reply_drafts")
      .update(patch)
      .eq("id", id)
      .eq("org_id", orgId)
      .select(
        "id, conversation_id, source_message_id, subject, body, status, approved_by, approved_at, is_demo, created_at",
      )
      .single();
    if (updateError) throw new Error(updateError.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "reply.draft_updated",
      entityType: "reply_draft",
      entityId: id,
      metadata: {
        from: draft.status,
        to: (patch.status as string | undefined) ?? draft.status,
        contentChanged,
      },
    });

    return NextResponse.json({ draft: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("inbox:reply");

    const { data: draft, error } = await supabase
      .from("reply_drafts")
      .select("id, status")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!draft) return jsonError("Reply draft not found", 404);
    if (draft.status !== "draft" && draft.status !== "rejected") {
      return jsonError("Only draft or rejected replies can be deleted", 400);
    }

    const { error: deleteError } = await supabase
      .from("reply_drafts")
      .delete()
      .eq("id", id)
      .eq("org_id", orgId);
    if (deleteError) throw new Error(deleteError.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "reply.draft_deleted",
      entityType: "reply_draft",
      entityId: id,
      metadata: { status: draft.status },
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
