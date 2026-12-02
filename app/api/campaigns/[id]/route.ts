import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { canTransitionCampaign } from "@/lib/phase3/campaign";
import { campaignUpdateSchema } from "@/lib/validation";

const FIELD_MAP: Record<string, string> = {
  name: "name",
  businessProfileId: "business_profile_id",
  icpProfileId: "icp_profile_id",
  budgetAmount: "budget_amount",
  dailySendLimit: "daily_send_limit",
  sendingWindowStart: "sending_window_start",
  sendingWindowEnd: "sending_window_end",
  timezone: "timezone",
  requiresVerifiedEmail: "requires_verified_email",
  reviewNotes: "review_notes",
};

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("campaigns:manage");
    const input = campaignUpdateSchema.parse(await readJson(request));

    const { data: campaign, error } = await supabase
      .from("campaigns")
      .select("id, status, approved_at")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!campaign) return jsonError("Campaign not found", 404);

    const patch: Record<string, unknown> = {};
    for (const [inputKey, column] of Object.entries(FIELD_MAP)) {
      const value = (input as Record<string, unknown>)[inputKey];
      if (value !== undefined) patch[column] = value;
    }

    const settingsChanged = Object.keys(patch).length > 0;
    if (
      settingsChanged &&
      ["scheduled", "active", "completed", "archived"].includes(String(campaign.status))
    ) {
      return jsonError(
        "Campaign settings can only change while a campaign is draft, review, approved or paused",
        400,
      );
    }

    if (input.status) {
      if (!canTransitionCampaign(String(campaign.status), input.status)) {
        return jsonError(
          `Campaign cannot move from ${campaign.status} to ${input.status}`,
          400,
        );
      }
      if (input.status === "active" && !campaign.approved_at) {
        return jsonError("Approve the campaign before activating delivery", 400);
      }
      patch.status = input.status;
    }

    if (!Object.keys(patch).length) {
      return jsonError("No changes supplied", 400);
    }

    const { data: updated, error: updateError } = await supabase
      .from("campaigns")
      .update(patch)
      .eq("id", id)
      .eq("org_id", orgId)
      .select(
        "id, name, status, daily_send_limit, sending_window_start, sending_window_end, timezone, requires_verified_email, approved_at, review_notes",
      )
      .single();
    if (updateError) throw new Error(updateError.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: input.status ? "campaign.status_updated" : "campaign.updated",
      entityType: "campaign",
      entityId: id,
      metadata: {
        from: campaign.status,
        to: updated.status,
        fields: Object.keys(patch),
      },
    });

    return NextResponse.json({ campaign: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId, role } = await getAuthContext("campaigns:manage");
    if (role !== "owner" && role !== "admin") {
      return jsonError("Only owners and admins can delete campaigns", 403);
    }

    const { data: campaign } = await supabase
      .from("campaigns")
      .select("id, name, status")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (!campaign) return jsonError("Campaign not found", 404);
    if (!["draft", "archived"].includes(String(campaign.status))) {
      return jsonError("Only draft or archived campaigns can be deleted", 400);
    }

    const { error } = await supabase
      .from("campaigns")
      .delete()
      .eq("id", id)
      .eq("org_id", orgId);
    if (error) throw new Error(error.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "campaign.deleted",
      entityType: "campaign",
      entityId: id,
      metadata: { name: campaign.name, status: campaign.status },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
