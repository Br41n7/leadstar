import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { AuthorizationError } from "@/lib/http";
import { hasPermission, type Permission } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/lib/types";

export const ACTIVE_ORG_COOKIE = "leadstar_org";

export type AuthContext = {
  user: User;
  supabase: SupabaseClient;
  orgId: string;
  orgName: string;
  role: OrgRole;
};

export async function getSessionUser(): Promise<User | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ?? null;
}

export async function requireUser(): Promise<{ user: User; supabase: SupabaseClient }> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) redirect("/login");
  return { user, supabase };
}

export async function listMemberships(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from("organization_members")
    .select("org_id, role, status, organizations(id, name, slug)")
    .eq("user_id", userId)
    .eq("status", "active");

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getAuthContext(requiredPermission?: Permission): Promise<AuthContext> {
  const { user, supabase } = await requireUser();
  const memberships = await listMemberships(supabase, user.id);

  if (memberships.length === 0) redirect("/onboarding/organization");

  const cookieStore = await cookies();
  const activeOrgId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value;
  const membership =
    memberships.find((item) => item.org_id === activeOrgId) ?? memberships[0];

  const organization = Array.isArray(membership.organizations)
    ? membership.organizations[0]
    : membership.organizations;

  if (!organization) redirect("/onboarding/organization");

  const role = membership.role as OrgRole;
  if (requiredPermission && !hasPermission(role, requiredPermission)) {
    throw new AuthorizationError();
  }

  return {
    user,
    supabase,
    orgId: membership.org_id,
    orgName: organization.name,
    role,
  };
}

export async function requireOrgContext(
  orgId: string,
  requiredPermission?: Permission,
): Promise<{ user: User; supabase: SupabaseClient; role: OrgRole }> {
  const { user, supabase } = await requireUser();

  const { data: membership, error } = await supabase
    .from("organization_members")
    .select("role, status")
    .eq("org_id", orgId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!membership) throw new AuthorizationError();

  const role = membership.role as OrgRole;
  if (requiredPermission && !hasPermission(role, requiredPermission)) {
    throw new AuthorizationError();
  }

  return { user, supabase, role };
}

export async function isPlatformAdmin(email: string | undefined): Promise<boolean> {
  if (!email) return false;
  const admin = (await import("@/lib/supabase/admin")).createAdminClient();
  const { data } = await admin
    .from("platform_admins")
    .select("email")
    .eq("email", email.toLowerCase())
    .maybeSingle();
  return Boolean(data);
}
