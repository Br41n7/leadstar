import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, readJson } from "@/lib/http";
import { recordAudit } from "@/lib/phase2/audit";
import { businessProfileCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const { user, supabase, orgId } = await getAuthContext("profile:create");
    const input = businessProfileCreateSchema.parse(await readJson(request));

    const { data, error } = await supabase
      .from("business_profiles")
      .insert({
        org_id: orgId,
        name: input.name,
        website: input.website,
        description: input.description || null,
        products_services: input.productsServices ?? [],
        target_regions: input.targetRegions ?? [],
        value_propositions: input.valuePropositions ?? [],
        business_model: input.businessModel || null,
        status: "pending",
        created_by: user.id,
      })
      .select(
        "id, name, website, description, status, created_at, updated_at",
      )
      .single();

    if (error) throw new Error(error.message);
    await recordAudit(supabase, {
      orgId,
      actorUserId: user.id,
      action: "business_profile.created",
      entityType: "business_profile",
      entityId: data.id,
      metadata: { name: data.name },
    });

    return NextResponse.json({ profile: data }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET() {
  try {
    const { supabase, orgId } = await getAuthContext("org:read");
    const { data, error } = await supabase
      .from("business_profiles")
      .select(
        "id, name, website, description, status, is_demo, created_at, updated_at",
      )
      .eq("org_id", orgId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return NextResponse.json({ profiles: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase, orgId } = await getAuthContext("profile:delete");
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError("Invalid profile id", 400);

    const { error } = await supabase
      .from("business_profiles")
      .delete()
      .eq("id", id)
      .eq("org_id", orgId);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
