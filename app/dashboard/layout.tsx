import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getAuthContext, listMemberships } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, supabase, orgId, orgName } = await getAuthContext();
  const memberships = await listMemberships(supabase, user.id);
  const organizations = memberships.flatMap((membership) => {
    const org = Array.isArray(membership.organizations)
      ? membership.organizations[0]
      : membership.organizations;
    return org ? [{ id: org.id, name: org.name, slug: org.slug }] : [];
  });

  const [{ data: wallet }, { count: unread }] = await Promise.all([
    supabase
      .from("wallets")
      .select("balance_credits")
      .eq("org_id", orgId)
      .maybeSingle(),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("org_id", orgId)
      .is("read_at", null),
  ]);

  return (
    <DashboardShell
      org={{ id: orgId, name: orgName, slug: organizations.find((o) => o.id === orgId)?.slug || "" }}
      organizations={organizations.length ? organizations : [{ id: orgId, name: orgName, slug: "" }]}
      userEmail={user.email ?? ""}
      credits={wallet?.balance_credits ?? 0}
      unreadNotifications={unread ?? 0}
    >
      {children}
    </DashboardShell>
  );
}
