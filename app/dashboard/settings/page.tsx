import { PageHeading } from "@/components/dashboard/page-heading";
import { SettingsForms } from "@/components/dashboard/settings-forms";
import { getAuthContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { user, supabase, orgId, role } = await getAuthContext();
  const canManage = hasPermission(role, "org:members");

  const [{ data: org }, { data: members }, { data: invitations }] = await Promise.all([
    supabase.from("organizations").select("name, slug").eq("id", orgId).single(),
    supabase
      .from("organization_members")
      .select("id, user_id, role, status")
      .eq("org_id", orgId)
      .order("created_at", { ascending: true }),
    supabase
      .from("organization_invitations")
      .select("id, email, role, expires_at, accepted_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
  ]);

  const memberIds = (members ?? []).map((member) => member.user_id);
  const { data: profiles } = memberIds.length
    ? await supabase
        .from("profiles")
        .select("id, email, full_name")
        .in("id", memberIds)
    : { data: [] };
  const profileById = new Map(
    (profiles ?? []).map((profile) => [profile.id, profile]),
  );
  const teamMembers = (members ?? []).map((member) => ({
    ...member,
    email: profileById.get(member.user_id)?.email ?? null,
    full_name: profileById.get(member.user_id)?.full_name ?? null,
  }));

  return (
    <>
      <PageHeading
        title="Organization settings"
        description={`${org?.name || "Workspace"} · /${org?.slug || ""}`}
      />
      <SettingsForms
        orgId={orgId}
        currentUserId={user.id}
        members={teamMembers}
        invitations={invitations ?? []}
        canManage={canManage}
      />
    </>
  );
}
