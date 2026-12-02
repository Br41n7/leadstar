import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { canCancelMeeting } from "@/lib/phase4/meetings";
import { getProvider } from "@/lib/providers";
import { meetingCancelSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { user, supabase, orgId } = await getAuthContext("meetings:manage");
    const input = meetingCancelSchema.parse(await readJson(request));

    const { data: meeting, error } = await supabase
      .from("meetings")
      .select("id, lead_id, conversation_id, status, provider_event_id")
      .eq("id", id)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!meeting) return jsonError("Meeting not found", 404);
    if (!canCancelMeeting(String(meeting.status))) {
      return jsonError("This meeting can no longer be cancelled", 400);
    }

    if (meeting.provider_event_id) {
      await getProvider("calendar").cancelEvent({
        orgId,
        eventId: String(meeting.provider_event_id),
        confirm: true,
        reason: input.reason,
      });
    }

    const cancelledAt = new Date().toISOString();
    const { data: updated, error: updateError } = await supabase
      .from("meetings")
      .update({ status: "cancelled", cancelled_at: cancelledAt })
      .eq("id", id)
      .eq("org_id", orgId)
      .select("id, status, cancelled_at")
      .single();
    if (updateError) throw new Error(updateError.message);

    if (meeting.lead_id) {
      const { count } = await supabase
        .from("meetings")
        .select("id", { count: "exact", head: true })
        .eq("org_id", orgId)
        .eq("lead_id", meeting.lead_id)
        .in("status", ["proposed", "confirmed", "rescheduled"]);
      if (!count) {
        await supabase
          .from("leads")
          .update({ status: "interested" })
          .eq("id", meeting.lead_id)
          .eq("org_id", orgId)
          .eq("status", "meeting_booked");
      }
    }

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "meeting.cancelled",
      entityType: "meeting",
      entityId: id,
      metadata: { reason: input.reason ?? null, explicitConfirmation: true },
    });

    return NextResponse.json({ meeting: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
