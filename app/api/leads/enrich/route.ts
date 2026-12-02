import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { enqueueTrackedJob } from "@/lib/jobs/tracking";
import { recordAudit } from "@/lib/phase2/audit";
import { leadIdsSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { user, supabase, orgId } = await getAuthContext("leads:manage");
    const input = leadIdsSchema.parse(await readJson(request));

    const { data: leads, error } = await supabase
      .from("leads")
      .select("id")
      .eq("org_id", orgId)
      .in("id", input.leadIds);
    if (error) throw new Error(error.message);
    const found = new Set((leads ?? []).map((lead) => lead.id as string));
    const missing = input.leadIds.filter((id) => !found.has(id));
    if (missing.length) return jsonError("One or more leads were not found", 404);

    const jobs = [];
    for (const leadId of input.leadIds) {
      const queued = await enqueueTrackedJob({
        supabase,
        orgId,
        type: "contact_enrichment",
        payload: { leadId, createdBy: user.id },
        idempotencyKey: `contact_enrichment:${leadId}:${Math.floor(Date.now() / 30_000)}`,
      });
      jobs.push({ leadId, ...queued });
    }
    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "contact_enrichment.queued",
      entityType: "lead",
      entityId: null,
      metadata: { leadIds: input.leadIds, jobs: jobs.length },
    });
    return NextResponse.json({ jobs }, { status: 202 });
  } catch (error) {
    return handleApiError(error);
  }
}
