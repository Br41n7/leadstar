import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { emailTemplateFromDraftSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("outreach:manage");
    const input = emailTemplateFromDraftSchema.parse(await readJson(request));

    const { data: draft, error } = await supabase
      .from("email_drafts")
      .select("id, subject, body, tone, is_demo")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!draft) return jsonError("Email draft not found", 404);

    const { data: template, error: insertError } = await supabase
      .from("email_templates")
      .insert({
        org_id: orgId,
        name: input.name,
        subject: draft.subject,
        body: draft.body,
        tone: draft.tone,
        is_demo: Boolean(draft.is_demo),
        created_by: user.id,
      })
      .select("id, name, subject, body")
      .single();
    if (insertError) throw new Error(insertError.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "email_template.created_from_draft",
      entityType: "email_template",
      entityId: template.id,
      metadata: { draftId: id },
    });

    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
