import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { appUrl } from "@/lib/env";
import { handleApiError, readJson } from "@/lib/http";
import { requireOrgContext } from "@/lib/auth";
import { invitationCreateSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ orgId: string }> },
) {
  try {
    const { orgId } = await params;
    const { supabase } = await requireOrgContext(orgId, "org:invite");
    const { data, error } = await supabase
      .from("organization_invitations")
      .select("id, email, role, expires_at, accepted_at, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    return NextResponse.json({ invitations: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ orgId: string }> },
) {
  try {
    const { orgId } = await params;
    const { user, supabase } = await requireOrgContext(orgId, "org:invite");
    const input = invitationCreateSchema.parse(await readJson(request));

    // Only the SHA-256 digest is persisted. The raw token exists only in the
    // invitation link sent to the invitee.
    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();

    const { data, error } = await supabase
      .from("organization_invitations")
      .insert({
        org_id: orgId,
        email: input.email.toLowerCase(),
        role: input.role,
        token_hash: tokenHash,
        expires_at: expiresAt,
        invited_by: user.id,
      })
      .select("id, email, role, expires_at, created_at")
      .single();

    if (error) throw new Error(error.message);

    return NextResponse.json(
      {
        invitation: data,
        inviteUrl: `${appUrl}/invitations/${token}`,
        delivery: "link_only",
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
