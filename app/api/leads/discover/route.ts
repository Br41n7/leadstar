import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { enqueueTrackedJob, hashJobPayload } from "@/lib/jobs/tracking";
import { recordAudit } from "@/lib/phase2/audit";
import { leadDiscoverySchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { user, supabase, orgId } = await getAuthContext("leads:manage");
    const input = leadDiscoverySchema.parse(await readJson(request));

    const hasFilters = Boolean(
      input.icpProfileId ||
        input.businessProfileId ||
        input.keywords?.length ||
        input.industries?.length ||
        input.countries?.length ||
        input.city ||
        input.jobTitles?.length,
    );
    if (!hasFilters) {
      return jsonError(
        "Choose an ICP, business profile, or at least one search filter",
        400,
      );
    }

    if (input.icpProfileId) {
      const { data } = await supabase
        .from("icp_profiles")
        .select("id")
        .eq("id", input.icpProfileId)
        .eq("org_id", orgId)
        .maybeSingle();
      if (!data) return jsonError("ICP not found", 404);
    }
    if (input.businessProfileId) {
      const { data } = await supabase
        .from("business_profiles")
        .select("id")
        .eq("id", input.businessProfileId)
        .eq("org_id", orgId)
        .maybeSingle();
      if (!data) return jsonError("Business profile not found", 404);
    }

    const { jobId, duplicate } = await enqueueTrackedJob({
      supabase,
      orgId,
      type: "lead_discovery",
      payload: { ...input, createdBy: user.id },
      // Identical filters from the same user dedupe within a minute, while
      // different searches still create separate jobs.
      idempotencyKey: `lead_discovery:${user.id}:${hashJobPayload({
        ...input,
        createdBy: user.id,
      })}:${Math.floor(Date.now() / 60_000)}`,
    });
    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "lead_discovery.queued",
      entityType: "lead_discovery",
      entityId: null,
      metadata: {
        jobId,
        icpProfileId: input.icpProfileId ?? null,
        businessProfileId: input.businessProfileId ?? null,
        limit: input.limit,
      },
    });

    return NextResponse.json({ jobId, duplicate }, { status: 202 });
  } catch (error) {
    return handleApiError(error);
  }
}
