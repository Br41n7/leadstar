import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError } from "@/lib/http";
import { jobIdSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const parsed = jobIdSchema.safeParse(id);
    if (!parsed.success) return jsonError("Invalid job id", 400);

    const { supabase, orgId } = await getAuthContext();
    const { data, error } = await supabase
      .from("background_jobs")
      .select("id, type, status, progress, error, created_at, updated_at")
      .eq("id", parsed.data)
      .eq("org_id", orgId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return jsonError("Job not found", 404);
    return NextResponse.json({ job: data });
  } catch (error) {
    return handleApiError(error);
  }
}
