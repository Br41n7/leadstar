import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleApiError, readJson } from "@/lib/http";
import { profileUpdateSchema } from "@/lib/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireUser();
    const { data, error } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return NextResponse.json({ profile: data });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, supabase } = await requireUser();
    const input = profileUpdateSchema.parse(await readJson(request));
    const { data, error } = await supabase
      .from("profiles")
      .update(input)
      .eq("id", user.id)
      .select("id, email, full_name, avatar_url")
      .single();

    if (error) throw new Error(error.message);
    return NextResponse.json({ profile: data });
  } catch (error) {
    return handleApiError(error);
  }
}
