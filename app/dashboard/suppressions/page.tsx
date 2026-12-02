import { PageHeading } from "@/components/dashboard/page-heading";
import { SuppressionManager } from "@/components/dashboard/suppression-manager";
import { getAuthContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function SuppressionsPage() {
  const { supabase, orgId, role } = await getAuthContext("outreach:read");

  const [{ data: entries, error }, { data: unsubscribes }] = await Promise.all([
    supabase
      .from("suppression_lists")
      .select("id, email, domain, reason, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("unsubscribe_records")
      .select("id, email, reason, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeading
        title="Suppressions"
        description="Suppressed addresses and domains are blocked from delivery by the worker. Unsubscribe records are append-only: removing a suppression row never re-enables a contact who opted out."
      />
      <SuppressionManager
        entries={(entries ?? []).map((entry) => ({
          id: entry.id as string,
          email: (entry.email as string | null) ?? null,
          domain: (entry.domain as string | null) ?? null,
          reason: entry.reason as string,
          createdAt: entry.created_at as string,
        }))}
        unsubscribes={(unsubscribes ?? []).map((record) => ({
          id: record.id as string,
          email: record.email as string,
          reason: record.reason as string,
          createdAt: record.created_at as string,
        }))}
        canManage={hasPermission(role, "suppressions:manage")}
      />
    </>
  );
}
