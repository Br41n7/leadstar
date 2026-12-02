import { NextResponse } from "next/server";
import { requireOrgContext } from "@/lib/auth";
import { handleApiError, readJson } from "@/lib/http";
import { memberRoleSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ orgId: string }> },
) {
  try {
    const { orgId } = await params;
    const { supabase } = await requireOrgContext(orgId, "org:members");
    const { data, error } = await supabase
      .from("organization_members")
      .select("id, user_id, role, status, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: true });

    if (error) throw new Error(error.message);
    return NextResponse.json({ members: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ orgId: string }> },
) {
  try {
    const { orgId } = await params;
    const { user, supabase, role: actorRole } = await requireOrgContext(
      orgId,
      "org:members",
    );
    const body = await readJson<Record<string, unknown>>(request);
    const targetUserId = String(body.user_id || "");
    const { role } = memberRoleSchema.parse(body);

    if (targetUserId === user.id) {
      return NextResponse.json(
        { error: { message: "You cannot change your own role" } },
        { status: 400 },
      );
    }

    const { data: target, error: targetError } = await supabase
      .from("organization_members")
      .select("role")
      .eq("org_id", orgId)
      .eq("user_id", targetUserId)
      .eq("status", "active")
      .maybeSingle();

    if (targetError) throw new Error(targetError.message);
    if (!target) {
      return NextResponse.json(
        { error: { message: "Member not found" } },
        { status: 404 },
      );
    }
    if (target.role === "owner" && actorRole !== "owner") {
      return NextResponse.json(
        { error: { message: "Only an owner can change another owner's role" } },
        { status: 403 },
      );
    }

    const { error } = await supabase
      .from("organization_members")
      .update({ role })
      .eq("org_id", orgId)
      .eq("user_id", targetUserId)
      .eq("status", "active");

    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ orgId: string }> },
) {
  try {
    const { orgId } = await params;
    const { user, supabase, role: actorRole } = await requireOrgContext(
      orgId,
      "org:members",
    );
    const targetUserId = new URL(request.url).searchParams.get("user_id") || "";

    if (targetUserId === user.id) {
      return NextResponse.json(
        { error: { message: "You cannot remove yourself" } },
        { status: 400 },
      );
    }

    const { data: target, error: targetError } = await supabase
      .from("organization_members")
      .select("role")
      .eq("org_id", orgId)
      .eq("user_id", targetUserId)
      .eq("status", "active")
      .maybeSingle();

    if (targetError) throw new Error(targetError.message);
    if (!target) {
      return NextResponse.json(
        { error: { message: "Member not found" } },
        { status: 404 },
      );
    }
    if (target.role === "owner" && actorRole !== "owner") {
      return NextResponse.json(
        { error: { message: "Only an owner can remove another owner" } },
        { status: 403 },
      );
    }

    const { error } = await supabase
      .from("organization_members")
      .update({ status: "removed" })
      .eq("org_id", orgId)
      .eq("user_id", targetUserId);

    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
