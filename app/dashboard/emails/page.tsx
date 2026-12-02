import { PageHeading } from "@/components/dashboard/page-heading";
import { EmailStudio } from "@/components/dashboard/email-studio";
import { getAuthContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { normalizeRelation } from "@/lib/relations";

export const dynamic = "force-dynamic";

export default async function EmailStudioPage() {
  const { supabase, orgId, role } = await getAuthContext("outreach:read");

  const [
    { data: leads, error: leadError },
    { data: campaigns, error: campaignError },
    { data: drafts, error: draftError },
  ] = await Promise.all([
    supabase
      .from("leads")
      .select(
        "id, full_name, company_name, business_email, email_verification_status, is_demo",
      )
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("campaigns")
      .select("id, name, status")
      .eq("org_id", orgId)
      .in("status", ["draft", "review", "approved", "scheduled", "active", "paused"])
      .order("created_at", { ascending: false }),
    supabase
      .from("email_drafts")
      .select(
        "id, lead_id, subject, body, status, purpose, tone, is_demo, provider, created_at, approved_at, leads(full_name, company_name, business_email)",
      )
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (leadError) throw new Error(leadError.message);
  if (campaignError) throw new Error(campaignError.message);
  if (draftError) throw new Error(draftError.message);

  const draftRows = (drafts ?? []).map((draft) => {
    const lead = normalizeRelation(draft.leads);
    return {
      id: draft.id as string,
      leadId: draft.lead_id as string,
      subject: draft.subject as string,
      body: draft.body as string,
      status: draft.status as string,
      purpose: draft.purpose as string,
      tone: (draft.tone as string | null) ?? null,
      isDemo: Boolean(draft.is_demo),
      provider: (draft.provider as string | null) ?? null,
      createdAt: draft.created_at as string,
      approvedAt: (draft.approved_at as string | null) ?? null,
      leadName: (lead?.full_name as string | null) ?? null,
      companyName: (lead?.company_name as string | null) ?? null,
      businessEmail: (lead?.business_email as string | null) ?? null,
    };
  });

  return (
    <>
      <PageHeading
        title="Email studio"
        description="Generate draft-only outreach from stored lead and business context. Draft approval is not sending permission; every campaign still needs explicit human approval and a confirmed delivery run."
      />
      <EmailStudio
        leads={(leads ?? []).map((lead) => ({
          id: lead.id as string,
          fullName: (lead.full_name as string | null) ?? "Unnamed lead",
          companyName: (lead.company_name as string | null) ?? null,
          businessEmail: (lead.business_email as string | null) ?? null,
          verification: (lead.email_verification_status as string | null) ?? "unknown",
          isDemo: Boolean(lead.is_demo),
        }))}
        campaigns={(campaigns ?? []).map((campaign) => ({
          id: campaign.id as string,
          name: campaign.name as string,
          status: campaign.status as string,
        }))}
        drafts={draftRows}
        canGenerate={hasPermission(role, "outreach:generate")}
        canManage={hasPermission(role, "outreach:manage")}
      />
    </>
  );
}
