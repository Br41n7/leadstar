import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { campaignSequenceUpdateSchema } from "@/lib/validation";

const FIELD_MAP: Record<string, string> = {
  dayOffset: "day_offset",
  channel: "channel",
  subject: "subject",
  body: "body",
  templateId: "template_id",
  isEnabled: "is_enabled",
};

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; sequenceId: string }> },
) {
  try {
    const { id, sequenceId } = await params;
    const { user, supabase, orgId } = await getAuthContext("campaigns:manage");
    const input = campaignSequenceUpdateSchema.parse(await readJson(request));

    const { data: campaign } = await supabase
      .from("campaigns")
      .select("id, status")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (!campaign) return jsonError("Campaign not found", 404);
    if (!["draft", "review"].includes(String(campaign.status))) {
      return jsonError("Sequence steps can only change while a campaign is draft or in review", 400);
    }

    const { data: sequence } = await supabase
      .from("campaign_sequences")
      .select("id, template_id, subject, body")
      .eq("id", sequenceId)
      .eq("campaign_id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (!sequence) return jsonError("Sequence step not found", 404);

    if (input.templateId) {
      const { data: template } = await supabase
        .from("email_templates")
        .select("id")
        .eq("id", input.templateId)
        .eq("org_id", orgId)
        .maybeSingle();
      if (!template) return jsonError("Email template not found", 404);
    }

    const patch: Record<string, unknown> = {};
    for (const [inputKey, column] of Object.entries(FIELD_MAP)) {
      const value = (input as Record<string, unknown>)[inputKey];
      if (value !== undefined) patch[column] = value;
    }
    if (!Object.keys(patch).length) return jsonError("No changes supplied", 400);

    const nextTemplate =
      input.templateId !== undefined ? input.templateId : sequence.template_id;
    const nextSubject =
      input.subject !== undefined ? input.subject : sequence.subject;
    const nextBody = input.body !== undefined ? input.body : sequence.body;
    if (!nextTemplate && (!nextSubject || !nextBody)) {
      return jsonError(
        "A sequence step needs a saved template or both a subject and body",
        400,
      );
    }

    const { data: updated, error } = await supabase
      .from("campaign_sequences")
      .update(patch)
      .eq("id", sequenceId)
      .eq("campaign_id", id)
      .eq("org_id", orgId)
      .select("id, day_offset, channel, template_id, subject, body, is_enabled")
      .single();
    if (error) {
      if (error.code === "23505") {
        return jsonError("A sequence step already exists for that day offset", 409);
      }
      throw new Error(error.message);
    }

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "campaign.sequence_updated",
      entityType: "campaign_sequence",
      entityId: sequenceId,
      metadata: { campaignId: id, fields: Object.keys(patch) },
    });

    return NextResponse.json({ sequence: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; sequenceId: string }> },
) {
  try {
    const { id, sequenceId } = await params;
    const { user, supabase, orgId } = await getAuthContext("campaigns:manage");

    const { data: campaign } = await supabase
      .from("campaigns")
      .select("id, status")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (!campaign) return jsonError("Campaign not found", 404);
    if (!["draft", "review"].includes(String(campaign.status))) {
      return jsonError("Sequence steps can only change while a campaign is draft or in review", 400);
    }

    const { error } = await supabase
      .from("campaign_sequences")
      .delete()
      .eq("id", sequenceId)
      .eq("campaign_id", id)
      .eq("org_id", orgId);
    if (error) throw new Error(error.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "campaign.sequence_removed",
      entityType: "campaign_sequence",
      entityId: sequenceId,
      metadata: { campaignId: id },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
