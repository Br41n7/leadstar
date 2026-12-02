import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("suppressions:manage");

    const { data: entry, error } = await supabase
      .from("suppression_lists")
      .select("id, email, domain, reason")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!entry) return jsonError("Suppression not found", 404);

    const { error: deleteError } = await supabase
      .from("suppression_lists")
      .delete()
      .eq("id", id)
      .eq("org_id", orgId);
    if (deleteError) throw new Error(deleteError.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "suppression.removed",
      entityType: "suppression_list",
      entityId: id,
      metadata: { email: entry.email, domain: entry.domain, reason: entry.reason },
    });

    return NextResponse.json({
      ok: true,
      note:
        entry.reason === "unsubscribe"
          ? "An unsubscribe record is append-only; the contact stays opted out even after this row is removed."
          : null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
