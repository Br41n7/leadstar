import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { icpCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { user, supabase, orgId } = await getAuthContext("icp:manage");
    const input = icpCreateSchema.parse(await readJson(request));

    if (input.businessProfileId) {
      const { data: profile } = await supabase
        .from("business_profiles")
        .select("id")
        .eq("id", input.businessProfileId)
        .eq("org_id", orgId)
        .maybeSingle();
      if (!profile) return jsonError("Business profile not found", 404);
    }

    const { data, error } = await supabase
      .from("icp_profiles")
      .insert({
        org_id: orgId,
        business_profile_id: input.businessProfileId ?? null,
        name: input.name,
        description: input.description || null,
        criteria: input.criteria,
        status: input.status,
        created_by: user.id,
      })
      .select(
        "id, name, description, criteria, status, business_profile_id, created_at",
      )
      .single();
    if (error) throw new Error(error.message);

    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "icp.created",
      entityType: "icp_profile",
      entityId: data.id,
      metadata: { name: data.name, status: data.status },
    });
    return NextResponse.json({ icp: data }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET() {
  try {
    const { supabase, orgId } = await getAuthContext("org:read");
    const { data, error } = await supabase
      .from("icp_profiles")
      .select(
        "id, name, description, criteria, status, business_profile_id, is_demo, created_at",
      )
      .eq("org_id", orgId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return NextResponse.json({ icps: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}
