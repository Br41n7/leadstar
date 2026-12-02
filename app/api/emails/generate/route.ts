import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { enqueueTrackedJob, hashJobPayload } from "@/lib/jobs/tracking";
import { recordAudit } from "@/lib/phase2/audit";
import { emailGenerateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { user, supabase, orgId } = await getAuthContext("outreach:generate");
    const input = emailGenerateSchema.parse(await readJson(request));

    const { data: lead, error } = await supabase
      .from("leads")
      .select("id, business_email, is_demo")
      .eq("id", input.leadId)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!lead) return jsonError("Lead not found", 404);

    let businessProfileId: string | null = null;
    if (input.campaignId) {
      const { data: campaign } = await supabase
        .from("campaigns")
        .select("id, business_profile_id")
        .eq("id", input.campaignId)
        .eq("org_id", orgId)
        .maybeSingle();
      if (!campaign) return jsonError("Campaign not found", 404);
      businessProfileId = (campaign.business_profile_id as string | null) ?? null;
    }
    if (input.sequenceId) {
      const { data: sequence } = await supabase
        .from("campaign_sequences")
        .select("id, campaign_id")
        .eq("id", input.sequenceId)
        .eq("org_id", orgId)
        .maybeSingle();
      if (!sequence) return jsonError("Sequence step not found", 404);
      if (input.campaignId && sequence.campaign_id !== input.campaignId) {
        return jsonError("Sequence step does not belong to that campaign", 400);
      }
    }

    const payload = {
      leadId: input.leadId,
      channel: input.channel,
      purpose: input.purpose,
      tone: input.tone,
      instructions: input.instructions ?? null,
      campaignId: input.campaignId ?? null,
      sequenceId: input.sequenceId ?? null,
      businessProfileId,
      createdBy: user.id,
    };

    const { jobId, duplicate } = await enqueueTrackedJob({
      supabase,
      orgId,
      type: "email_generation",
      payload,
      idempotencyKey: `email_generation:${user.id}:${hashJobPayload(payload)}:${Math.floor(Date.now() / 60_000)}`,
    });

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "email_generation.queued",
      entityType: "lead",
      entityId: input.leadId,
      metadata: {
        jobId,
        purpose: input.purpose,
        tone: input.tone,
        campaignId: input.campaignId ?? null,
      },
    });

    return NextResponse.json({ jobId, duplicate }, { status: 202 });
  } catch (error) {
    return handleApiError(error);
  }
}
