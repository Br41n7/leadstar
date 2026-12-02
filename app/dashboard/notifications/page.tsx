import { PageHeading } from "@/components/dashboard/page-heading";
import { NotificationsList } from "@/components/dashboard/notifications-list";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const { supabase, orgId } = await getAuthContext();
  const { data: notifications, error } = await supabase
    .from("notifications")
    .select("id, title, body, read_at, created_at")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeading title="Notifications" description="Workspace events and job outcomes." />
      <NotificationsList notifications={notifications ?? []} />
    </>
  );
}
