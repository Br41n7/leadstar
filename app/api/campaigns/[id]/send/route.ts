import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { enqueueTrackedJob } from "@/lib/jobs/tracking";
import { recordAudit } from "@/lib/phase2/audit";
import { campaignSendSchema } from "@/lib/validation";

/**
 * Explicit delivery run. Approval alone never sends: an owner or admin must
 * confirm each run, and the worker re-checks approval, suppression, opt-out,
 * verification and the sending window before any provider call.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("campaigns:approve");
    campaignSendSchema.parse(await readJson(request));

    const { data: campaign, error } = await supabase
      .from("campaigns")
      .select("id, status, approved_at")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!campaign) return jsonError("Campaign not found", 404);
    if (!campaign.approved_at) {
      return jsonError("Campaign has no human approval record", 400);
    }
    if (!["scheduled", "active"].includes(String(campaign.status))) {
      return jsonError("Campaign must be scheduled before a delivery run", 400);
    }

    const { jobId, duplicate } = await enqueueTrackedJob({
      supabase,
      orgId,
      type: "email_delivery",
      payload: { campaignId: id, createdBy: user.id },
      idempotencyKey: `email_delivery:${id}:${Math.floor(Date.now() / 60_000)}`,
    });

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "campaign.delivery_authorized",
      entityType: "campaign",
      entityId: id,
      metadata: { jobId, explicitConfirmation: true },
    });

    return NextResponse.json({ jobId, duplicate }, { status: 202 });
  } catch (error) {
    return handleApiError(error);
  }
}
