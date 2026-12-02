import Link from "next/link";
import { PageHeading } from "@/components/dashboard/page-heading";
import { CampaignCreateForm } from "@/components/dashboard/campaign-forms";
import { getAuthContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";

function statusClass(status: string): string {
  if (status === "approved") return "bg-emerald-500/15 text-emerald-400";
  if (status === "scheduled" || status === "active") return "bg-sky-500/15 text-sky-400";
  if (status === "paused" || status === "review") return "bg-amber-500/15 text-amber-400";
  if (status === "failed") return "bg-destructive/15 text-destructive";
  return "bg-muted text-muted-foreground";
}

export default async function CampaignsPage() {
  const { supabase, orgId, role } = await getAuthContext("campaigns:read");
  const canManage = hasPermission(role, "campaigns:manage");

  const [
    { data: campaigns, error },
    { data: profiles },
    { data: icps },
  ] = await Promise.all([
    supabase
      .from("campaigns")
      .select(
        "id, name, status, created_at, approved_at, daily_send_limit, requires_verified_email, campaign_sequences(id, is_enabled), campaign_leads(id)",
      )
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    supabase
      .from("business_profiles")
      .select("id, name")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    supabase
      .from("icp_profiles")
      .select("id, name, business_profile_id")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
  ]);
  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeading
        title="Campaigns"
        description="Build sequences, enroll leads, and route every campaign through review and owner/admin approval before scheduling. Nothing sends until an authorized human confirms a delivery run."
      />

      {canManage ? (
        <div className="mb-6">
          <CampaignCreateForm
            profiles={(profiles ?? []).map((profile) => ({
              id: profile.id as string,
              name: profile.name as string,
            }))}
            icps={(icps ?? []).map((icp) => ({
              id: icp.id as string,
              name: icp.name as string,
              businessProfileId: (icp.business_profile_id as string | null) ?? null,
            }))}
          />
        </div>
      ) : (
        <p className="mb-6 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Your role can review campaigns but not create or change them.
        </p>
      )}

      {campaigns?.length ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-border text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Campaign</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Steps</th>
                <th className="px-4 py-3 font-medium">Leads</th>
                <th className="px-4 py-3 font-medium">Daily limit</th>
                <th className="px-4 py-3 font-medium">Approval</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {campaigns.map((campaign) => {
                const sequences = (campaign.campaign_sequences ?? []) as Array<{
                  is_enabled: boolean;
                }>;
                const leads = (campaign.campaign_leads ?? []) as Array<{ id: string }>;
                return (
                  <tr key={campaign.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-medium">{campaign.name}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] uppercase ${statusClass(String(campaign.status))}`}
                      >
                        {campaign.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {sequences.filter((step) => step.is_enabled).length}/{sequences.length}
                    </td>
                    <td className="px-4 py-3">{leads.length}</td>
                    <td className="px-4 py-3">{campaign.daily_send_limit}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {campaign.approved_at
                        ? new Date(campaign.approved_at).toLocaleDateString()
                        : "Not approved"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/dashboard/campaigns/${campaign.id}`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">No campaigns yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Create a campaign, add sequence steps and enroll leads. No emails can be sent
            until you explicitly approve the campaign and confirm a delivery run.
          </p>
        </div>
      )}
    </>
  );
}
