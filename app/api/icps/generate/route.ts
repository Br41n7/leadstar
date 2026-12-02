import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { enqueueTrackedJob } from "@/lib/jobs/tracking";
import { recordAudit } from "@/lib/phase2/audit";
import { icpGenerateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { user, supabase, orgId } = await getAuthContext("icp:manage");
    const input = icpGenerateSchema.parse(await readJson(request));

    const { data: profile, error } = await supabase
      .from("business_profiles")
      .select("id, website")
      .eq("id", input.businessProfileId)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!profile) return jsonError("Business profile not found", 404);

    const { jobId, duplicate } = await enqueueTrackedJob({
      supabase,
      orgId,
      type: "icp_generation",
      payload: { businessProfileId: input.businessProfileId, createdBy: user.id },
      idempotencyKey: `icp_generation:${input.businessProfileId}:${Math.floor(Date.now() / 60_000)}`,
    });
    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "icp_generation.queued",
      entityType: "business_profile",
      entityId: input.businessProfileId,
      metadata: { jobId },
    });

    return NextResponse.json({ jobId, duplicate }, { status: 202 });
  } catch (error) {
    return handleApiError(error);
  }
}
