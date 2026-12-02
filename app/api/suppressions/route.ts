import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { normalizeDomain, normalizeEmail } from "@/lib/phase3/suppression";
import { suppressionCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { user, supabase, orgId } = await getAuthContext("suppressions:manage");
    const input = suppressionCreateSchema.parse(await readJson(request));

    const email = input.email ? normalizeEmail(input.email) : null;
    const domain = input.domain ? normalizeDomain(input.domain) : null;
    if (!email && !domain) return jsonError("Provide an email address or a domain", 400);

    const { data: entry, error } = await supabase
      .from("suppression_lists")
      .insert({
        org_id: orgId,
        email,
        domain,
        reason: input.reason,
        created_by: user.id,
      })
      .select("id, email, domain, reason, created_at")
      .single();
    if (error) {
      if (error.code === "23505") {
        return jsonError("That address or domain is already suppressed", 409);
      }
      throw new Error(error.message);
    }

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "suppression.created",
      entityType: "suppression_list",
      entityId: entry.id,
      metadata: { email, domain, reason: input.reason },
    });

    return NextResponse.json({ suppression: entry }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
