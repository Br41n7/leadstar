import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { emailDraftUpdateSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("outreach:manage");
    const input = emailDraftUpdateSchema.parse(await readJson(request));

    const { data: draft, error } = await supabase
      .from("email_drafts")
      .select("id, status")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!draft) return jsonError("Email draft not found", 404);
    if (draft.status === "archived") {
      return jsonError("Archived drafts cannot be edited", 400);
    }

    const patch: Record<string, unknown> = {};
    if (input.subject !== undefined) patch.subject = input.subject;
    if (input.body !== undefined) patch.body = input.body;
    if (input.status !== undefined) {
      patch.status = input.status;
      if (input.status === "approved") {
        patch.approved_by = user.id;
        patch.approved_at = new Date().toISOString();
      }
      if (input.status === "draft" || input.status === "rejected") {
        patch.approved_by = null;
        patch.approved_at = null;
      }
    }

    if (!Object.keys(patch).length) return jsonError("No changes supplied", 400);

    const { data: updated, error: updateError } = await supabase
      .from("email_drafts")
      .update(patch)
      .eq("id", id)
      .eq("org_id", orgId)
      .select(
        "id, subject, body, status, tone, purpose, approved_by, approved_at, updated_at",
      )
      .single();
    if (updateError) throw new Error(updateError.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action:
        input.status === "approved"
          ? "email_draft.approved"
          : input.status === "rejected"
            ? "email_draft.rejected"
            : "email_draft.updated",
      entityType: "email_draft",
      entityId: id,
      metadata: { from: draft.status, to: updated.status },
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
    const { user, supabase, orgId } = await getAuthContext("outreach:manage");

    const { data: draft } = await supabase
      .from("email_drafts")
      .select("id, status")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (!draft) return jsonError("Email draft not found", 404);
    if (!["draft", "rejected"].includes(String(draft.status))) {
      return jsonError("Only draft or rejected emails can be deleted", 400);
    }

    const { error } = await supabase
      .from("email_drafts")
      .delete()
      .eq("id", id)
      .eq("org_id", orgId);
    if (error) throw new Error(error.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "email_draft.deleted",
      entityType: "email_draft",
      entityId: id,
      metadata: {},
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
