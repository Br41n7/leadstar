import { NextResponse } from "next/server";
import { ACTIVE_ORG_COOKIE, requireOrgContext } from "@/lib/auth";
import { handleApiError } from "@/lib/http";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ orgId: string }> },
) {
  try {
    const { orgId } = await params;
    await requireOrgContext(orgId);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ACTIVE_ORG_COOKIE, orgId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
