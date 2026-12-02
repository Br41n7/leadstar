import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { appUrl } from "@/lib/env";
import { handleApiError, readJson } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { organizationCreateSchema } from "@/lib/validation";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ organizations: [] });

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("organizations")
      .select("id, name, slug, created_at")
      .order("created_at", { ascending: true });

    if (error) throw new Error(error.message);
    return NextResponse.json({ organizations: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: { message: "Not authenticated" } }, { status: 401 });
    }

    const input = organizationCreateSchema.parse(await readJson(request));
    const supabase = await createClient();

    // The SECURITY DEFINER RPC creates the organization and owner membership
    // atomically. RLS intentionally prevents a user from granting themselves a
    // role through two separate inserts.
    const { data: orgId, error: createError } = await supabase.rpc(
      "create_organization",
      { p_name: input.name, p_slug: input.slug },
    );

    if (createError) {
      if (createError.code === "23505") {
        return NextResponse.json(
          { error: { message: "That workspace URL is already taken" } },
          { status: 409 },
        );
      }
      throw new Error(createError.message);
    }

    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .select("id, name, slug")
      .eq("id", orgId)
      .single();

    if (orgError) throw new Error(orgError.message);
    return NextResponse.json({ organization: org, appUrl }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
