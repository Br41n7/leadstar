import { PageHeading } from "@/components/dashboard/page-heading";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  const { supabase, orgId } = await getAuthContext();
  const { data: campaigns, error } = await supabase
    .from("campaigns")
    .select("id, name, status, created_at")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeading
        title="Campaigns"
        description="Create, review and approve outreach sequences before anything is sent."
      />
      {campaigns?.length ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Campaign</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((campaign) => (
                <tr key={campaign.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">{campaign.name}</td>
                  <td className="px-4 py-3">{campaign.status}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(campaign.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">No campaigns yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Campaign creation arrives in Phase 3. No emails can be sent until you explicitly approve a campaign.
          </p>
        </div>
      )}
    </>
  );
}
