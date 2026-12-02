import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { campaignCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { user, supabase, orgId } = await getAuthContext("campaigns:manage");
    const input = campaignCreateSchema.parse(await readJson(request));

    if (input.businessProfileId) {
      const { data } = await supabase
        .from("business_profiles")
        .select("id")
        .eq("id", input.businessProfileId)
        .eq("org_id", orgId)
        .maybeSingle();
      if (!data) return jsonError("Business profile not found", 404);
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

    const { data: campaign, error } = await supabase
      .from("campaigns")
      .insert({
        org_id: orgId,
        name: input.name,
        status: "draft",
        business_profile_id: input.businessProfileId ?? null,
        icp_profile_id: input.icpProfileId ?? null,
        budget_amount: input.budgetAmount,
        daily_send_limit: input.dailySendLimit,
        sending_window_start: input.sendingWindowStart,
        sending_window_end: input.sendingWindowEnd,
        timezone: input.timezone,
        requires_verified_email: input.requiresVerifiedEmail,
        created_by: user.id,
      })
      .select("id, name, status, created_at")
      .single();
    if (error) throw new Error(error.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "campaign.created",
      entityType: "campaign",
      entityId: campaign.id,
      metadata: {
        dailySendLimit: input.dailySendLimit,
        requiresVerifiedEmail: input.requiresVerifiedEmail,
      },
    });

    return NextResponse.json({ campaign }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
