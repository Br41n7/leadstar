import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { enqueueTrackedJob, hashJobPayload } from "@/lib/jobs/tracking";
import { recordAudit } from "@/lib/phase2/audit";
import { emailRewriteSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("outreach:generate");
    const input = emailRewriteSchema.parse(await readJson(request));

    const { data: draft, error } = await supabase
      .from("email_drafts")
      .select(
        "id, lead_id, purpose, tone, subject, body, business_profile_id, campaign_id, sequence_id",
      )
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!draft) return jsonError("Email draft not found", 404);

    const payload = {
      leadId: draft.lead_id as string,
      draftId: id,
      mode: "rewrite",
      channel: "email",
      purpose: draft.purpose ?? "intro",
      tone: input.tone ?? draft.tone ?? "professional",
      instructions: input.instructions ?? null,
      campaignId: (draft.campaign_id as string | null) ?? null,
      sequenceId: (draft.sequence_id as string | null) ?? null,
      businessProfileId: (draft.business_profile_id as string | null) ?? null,
      createdBy: user.id,
    };

    const { jobId, duplicate } = await enqueueTrackedJob({
      supabase,
      orgId,
      type: "email_generation",
      payload,
      idempotencyKey: `email_rewrite:${user.id}:${hashJobPayload(payload)}:${Math.floor(Date.now() / 60_000)}`,
    });

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "email_draft.rewrite_queued",
      entityType: "email_draft",
      entityId: id,
      metadata: { jobId },
    });

    return NextResponse.json({ jobId, duplicate }, { status: 202 });
  } catch (error) {
    return handleApiError(error);
  }
}
