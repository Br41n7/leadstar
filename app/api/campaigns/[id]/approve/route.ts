import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { campaignApprovalBlockers } from "@/lib/phase3/campaign";
import { campaignApproveSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("campaigns:approve");
    const input = campaignApproveSchema.parse(await readJson(request));

    const { data: campaign, error } = await supabase
      .from("campaigns")
      .select("id, name, status, approved_at")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!campaign) return jsonError("Campaign not found", 404);

    const [{ count: sequenceCount }, { count: leadCount }] = await Promise.all([
      supabase
        .from("campaign_sequences")
        .select("id", { count: "exact", head: true })
        .eq("org_id", orgId)
        .eq("campaign_id", id)
        .eq("is_enabled", true),
      supabase
        .from("campaign_leads")
        .select("id", { count: "exact", head: true })
        .eq("org_id", orgId)
        .eq("campaign_id", id)
        .in("status", ["pending", "active"]),
    ]);

    const blockers = campaignApprovalBlockers({
      status: String(campaign.status),
      enabledSequences: sequenceCount ?? 0,
      enrolledLeads: leadCount ?? 0,
    });
    if (blockers.length) {
      return jsonError(blockers.join(" "), 400, { blockers });
    }

    const approvedAt = new Date().toISOString();
    const { data: updated, error: updateError } = await supabase
      .from("campaigns")
      .update({
        status: "approved",
        approved_by: user.id,
        approved_at: approvedAt,
        review_notes: input.reviewNotes ?? null,
      })
      .eq("id", id)
      .eq("org_id", orgId)
      .select("id, name, status, approved_by, approved_at, review_notes")
      .single();
    if (updateError) throw new Error(updateError.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "campaign.approved",
      entityType: "campaign",
      entityId: id,
      metadata: {
        sequences: sequenceCount ?? 0,
        leads: leadCount ?? 0,
        reviewNotes: input.reviewNotes ?? null,
      },
    });

    return NextResponse.json({ campaign: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
