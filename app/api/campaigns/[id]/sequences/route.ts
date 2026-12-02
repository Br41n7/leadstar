import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { campaignSequenceSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("campaigns:manage");
    const input = campaignSequenceSchema.parse(await readJson(request));

    const { data: campaign, error } = await supabase
      .from("campaigns")
      .select("id, status")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!campaign) return jsonError("Campaign not found", 404);
    if (!["draft", "review"].includes(String(campaign.status))) {
      return jsonError("Sequence steps can only change while a campaign is draft or in review", 400);
    }

    if (input.templateId) {
      const { data: template } = await supabase
        .from("email_templates")
        .select("id")
        .eq("id", input.templateId)
        .eq("org_id", orgId)
        .maybeSingle();
      if (!template) return jsonError("Email template not found", 404);
    }

    const { data: sequence, error: insertError } = await supabase
      .from("campaign_sequences")
      .insert({
        org_id: orgId,
        campaign_id: id,
        day_offset: input.dayOffset,
        channel: input.channel,
        template_id: input.templateId ?? null,
        subject: input.subject ?? null,
        body: input.body ?? null,
        is_enabled: input.isEnabled,
      })
      .select(
        "id, day_offset, channel, template_id, subject, body, is_enabled",
      )
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return jsonError("A sequence step already exists for that day offset", 409);
      }
      throw new Error(insertError.message);
    }

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "campaign.sequence_added",
      entityType: "campaign_sequence",
      entityId: sequence.id,
      metadata: { campaignId: id, dayOffset: input.dayOffset },
    });

    return NextResponse.json({ sequence }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
