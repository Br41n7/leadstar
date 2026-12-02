import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import {
  isValidTimeZone,
  meetingWindowError,
  resolveMeetingStatus,
} from "@/lib/phase4/meetings";
import { resolveMeetingTarget } from "@/lib/phase4/targets";
import { getProvider, isDemoProviderMode } from "@/lib/providers";
import { meetingCreateSchema } from "@/lib/validation";

/**
 * Books a meeting after explicit confirmation. The provider confirms or leaves
 * the event pending; the local status follows the provider result. Demo
 * providers always return pending, so demo meetings stay `proposed`.
 */
export async function POST(request: Request) {
  try {
    const { user, supabase, orgId } = await getAuthContext("meetings:manage");
    const input = meetingCreateSchema.parse(await readJson(request));

    const windowError = meetingWindowError({
      startsAt: input.startsAt,
      endsAt: input.endsAt,
    });
    if (windowError) return jsonError(windowError, 400);
    if (input.timeZone && !isValidTimeZone(input.timeZone)) {
      return jsonError("Use a valid IANA time zone such as Europe/London", 400);
    }

    // Mirrors the provider registry: a missing Google client id also selects the
    // demo calendar, which only returns fictional fixed slots in the past.
    const demoCalendar =
      (process.env.CALENDAR_PROVIDER ?? "demo").trim().toLowerCase() === "demo" ||
      isDemoProviderMode() ||
      !process.env.GOOGLE_CLIENT_ID;
    if (!demoCalendar && new Date(input.startsAt).getTime() < Date.now() - 5 * 60_000) {
      return jsonError("Meeting start must be in the future", 400);
    }

    const target = await resolveMeetingTarget(supabase, orgId, {
      leadId: input.leadId,
      conversationId: input.conversationId,
    });
    if (!target) return jsonError("Lead or conversation not found", 404);
    if (!target.email) return jsonError("This lead has no email address", 400);
    if (target.leadStatus === "unsubscribed") {
      return jsonError("This lead has opted out and cannot be booked", 400);
    }

    const provider = getProvider("calendar");
    const result = await provider.createEvent({
      orgId,
      confirm: true,
      title: input.title,
      start: input.startsAt,
      end: input.endsAt,
      timeZone: input.timeZone ?? "UTC",
      participants: [target.email],
      idempotencyKey: `meeting:${orgId}:${target.leadId}:${input.startsAt}`,
    });

    const status = resolveMeetingStatus({
      confirmed: result.confirmed,
      status: result.status,
    });
    const now = new Date().toISOString();

    const { data: meeting, error } = await supabase
      .from("meetings")
      .insert({
        org_id: orgId,
        lead_id: target.leadId,
        conversation_id: target.conversationId,
        title: input.title,
        starts_at: input.startsAt,
        ends_at: input.endsAt,
        timezone: input.timeZone ?? "UTC",
        status,
        provider_event_id: result.eventId,
        meeting_url: null,
        provider: result.provider,
        is_demo: result.isDemo,
        created_by: user.id,
        confirmed_at: status === "confirmed" ? now : null,
        notes: input.notes ?? null,
      })
      .select(
        "id, title, starts_at, ends_at, timezone, status, provider, is_demo, provider_event_id, created_at",
      )
      .single();
    if (error) throw new Error(error.message);

    if (status === "confirmed") {
      await supabase
        .from("leads")
        .update({ status: "meeting_booked" })
        .eq("id", target.leadId)
        .eq("org_id", orgId);
      if (target.conversationId) {
        await supabase
          .from("conversations")
          .update({ status: "closed" })
          .eq("id", target.conversationId)
          .eq("org_id", orgId);
      }
    }

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "meeting.created",
      entityType: "meeting",
      entityId: meeting.id,
      metadata: {
        leadId: target.leadId,
        conversationId: target.conversationId,
        provider: result.provider,
        status,
        isDemo: result.isDemo,
        explicitConfirmation: true,
      },
    });

    return NextResponse.json({ meeting }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
