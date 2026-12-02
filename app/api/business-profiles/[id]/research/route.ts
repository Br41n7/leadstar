import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError } from "@/lib/http";
import { enqueueTrackedJob } from "@/lib/jobs/tracking";
import { recordAudit } from "@/lib/phase2/audit";
import { jobIdSchema } from "@/lib/validation";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const parsed = jobIdSchema.safeParse(id);
    if (!parsed.success) return jsonError("Invalid business profile id", 400);

    const { user, supabase, orgId } = await getAuthContext("profile:update");
    const { data: profile, error } = await supabase
      .from("business_profiles")
      .select("id, website")
      .eq("id", parsed.data)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!profile) return jsonError("Business profile not found", 404);
    if (!profile.website) return jsonError("Add a website before running research", 400);

    const { jobId, duplicate } = await enqueueTrackedJob({
      supabase,
      orgId,
      type: "website_research",
      payload: { businessProfileId: parsed.data, createdBy: user.id },
      // Refresh at most once per minute per profile while blocking double-clicks.
      idempotencyKey: `website_research:${parsed.data}:${Math.floor(Date.now() / 60_000)}`,
    });
    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "business_research.queued",
      entityType: "business_profile",
      entityId: parsed.data,
      metadata: { jobId },
    });

    return NextResponse.json({ jobId, duplicate }, { status: 202 });
  } catch (error) {
    return handleApiError(error);
  }
}
