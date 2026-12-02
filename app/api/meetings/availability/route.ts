import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { isValidTimeZone } from "@/lib/phase4/meetings";
import { resolveMeetingTarget } from "@/lib/phase4/targets";
import { getProvider } from "@/lib/providers";
import { meetingAvailabilitySchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { supabase, orgId } = await getAuthContext("meetings:manage");
    const input = meetingAvailabilitySchema.parse(await readJson(request));

    if (input.timeZone && !isValidTimeZone(input.timeZone)) {
      return jsonError("Use a valid IANA time zone such as Europe/London", 400);
    }

    const from = new Date(input.from);
    const to = new Date(input.to);
    if (
      Number.isNaN(from.getTime()) ||
      Number.isNaN(to.getTime()) ||
      to.getTime() <= from.getTime()
    ) {
      return jsonError("The availability window is invalid", 400);
    }
    if (to.getTime() - from.getTime() > 31 * 24 * 60 * 60_000) {
      return jsonError("Look up availability within a 31-day window", 400);
    }

    const target = await resolveMeetingTarget(supabase, orgId, {
      leadId: input.leadId,
      conversationId: input.conversationId,
    });
    if (!target) return jsonError("Lead or conversation not found", 404);
    if (!target.email) return jsonError("This lead has no email address", 400);

    const provider = getProvider("calendar");
    const result = await provider.getAvailability({
      orgId,
      participants: [target.email],
      from: input.from,
      to: input.to,
      durationMinutes: input.durationMinutes,
      timeZone: input.timeZone ?? "UTC",
    });

    return NextResponse.json({
      slots: result.slots,
      provider: result.provider,
      isDemo: result.isDemo,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
