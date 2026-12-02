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
      .select("id, business_email")
      .eq("org_id", orgId)
      .in("id", input.leadIds);
    if (error) throw new Error(error.message);
    const byId = new Map((leads ?? []).map((lead) => [lead.id as string, lead]));
    const missing = input.leadIds.filter((id) => !byId.has(id));
    if (missing.length) return jsonError("One or more leads were not found", 404);
    const withoutEmail = input.leadIds.filter(
      (id) => !byId.get(id)?.business_email,
    );
    if (withoutEmail.length) {
      return jsonError("Every selected lead needs an email before verification", 400);
    }

    const jobs = [];
    for (const leadId of input.leadIds) {
      const queued = await enqueueTrackedJob({
        supabase,
        orgId,
        type: "email_verification",
        payload: { leadId, createdBy: user.id },
        idempotencyKey: `email_verification:${leadId}:${Math.floor(Date.now() / 30_000)}`,
      });
      jobs.push({ leadId, ...queued });
    }
    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "email_verification.queued",
      entityType: "lead",
      entityId: null,
      metadata: { leadIds: input.leadIds, jobs: jobs.length },
    });
    return NextResponse.json({ jobs }, { status: 202 });
  } catch (error) {
    return handleApiError(error);
  }
}
