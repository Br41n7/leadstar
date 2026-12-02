import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { campaignLeadsSchema } from "@/lib/validation";

async function loadEditableCampaign(
  supabase: Awaited<ReturnType<typeof getAuthContext>>["supabase"],
  orgId: string,
  campaignId: string,
) {
  const { data } = await supabase
    .from("campaigns")
    .select("id, status")
    .eq("id", campaignId)
    .eq("org_id", orgId)
    .maybeSingle();
  return data;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("campaigns:manage");
    const input = campaignLeadsSchema.parse(await readJson(request));

    const campaign = await loadEditableCampaign(supabase, orgId, id);
    if (!campaign) return jsonError("Campaign not found", 404);
    if (!["draft", "review"].includes(String(campaign.status))) {
      return jsonError("Leads can only be enrolled while a campaign is draft or in review", 400);
    }

    const { data: leads, error: leadError } = await supabase
      .from("leads")
      .select("id")
      .eq("org_id", orgId)
      .in("id", input.leadIds);
    if (leadError) throw new Error(leadError.message);
    const validIds = (leads ?? []).map((lead) => lead.id as string);
    if (!validIds.length) return jsonError("No matching leads found", 404);

    const { error } = await supabase.from("campaign_leads").upsert(
      validIds.map((leadId) => ({
        org_id: orgId,
        campaign_id: id,
        lead_id: leadId,
        status: "pending",
      })),
      { onConflict: "campaign_id,lead_id", ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "campaign.leads_enrolled",
      entityType: "campaign",
      entityId: id,
      metadata: { requested: input.leadIds.length, enrolled: validIds.length },
    });

    return NextResponse.json({ enrolled: validIds.length });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("campaigns:manage");
    const input = campaignLeadsSchema.parse(await readJson(request));

    const campaign = await loadEditableCampaign(supabase, orgId, id);
    if (!campaign) return jsonError("Campaign not found", 404);
    if (!["draft", "review"].includes(String(campaign.status))) {
      return jsonError("Leads can only be removed while a campaign is draft or in review", 400);
    }

    const { error } = await supabase
      .from("campaign_leads")
      .delete()
      .eq("org_id", orgId)
      .eq("campaign_id", id)
      .in("lead_id", input.leadIds);
    if (error) throw new Error(error.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "campaign.leads_removed",
      entityType: "campaign",
      entityId: id,
      metadata: { leadIds: input.leadIds },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
