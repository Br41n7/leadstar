import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { enqueueTrackedJob } from "@/lib/jobs/tracking";
import { recordAudit } from "@/lib/phase2/audit";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("campaigns:manage");
    // Scheduling accepts no options yet; still require a JSON body so accidental
    // form posts without a body fail fast.
    await readJson<Record<string, unknown>>(request);

    const { data: campaign, error } = await supabase
      .from("campaigns")
      .select("id, status, approved_at")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!campaign) return jsonError("Campaign not found", 404);
    if (!campaign.approved_at) {
      return jsonError("Campaign must be approved by an owner or admin before scheduling", 400);
    }
    if (campaign.status !== "approved") {
      return jsonError(`Campaign status "${campaign.status}" cannot be scheduled`, 400);
    }

    const { jobId, duplicate } = await enqueueTrackedJob({
      supabase,
      orgId,
      type: "campaign_scheduling",
      payload: { campaignId: id, createdBy: user.id },
      idempotencyKey: `campaign_scheduling:${id}:${Math.floor(Date.now() / 60_000)}`,
    });

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "campaign.schedule_queued",
      entityType: "campaign",
      entityId: id,
      metadata: { jobId },
    });

    return NextResponse.json({ jobId, duplicate }, { status: 202 });
  } catch (error) {
    return handleApiError(error);
  }
}
