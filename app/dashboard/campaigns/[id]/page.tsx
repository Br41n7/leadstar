import { notFound } from "next/navigation";
import { PageHeading } from "@/components/dashboard/page-heading";
import { CampaignDetail } from "@/components/dashboard/campaign-detail";
import { getAuthContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { normalizeRelation } from "@/lib/relations";

export const dynamic = "force-dynamic";

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, orgId, role } = await getAuthContext("campaigns:read");

  const [{ data: campaign, error }, { data: sequences }, { data: templates }, { data: enrollments }, { data: emails }, { data: leads }] =
    await Promise.all([
      supabase
        .from("campaigns")
        .select(
          "id, name, status, business_profile_id, icp_profile_id, budget_amount, daily_send_limit, sending_window_start, sending_window_end, timezone, approved_at, review_notes, requires_verified_email, created_at",
        )
        .eq("id", id)
        .eq("org_id", orgId)
        .maybeSingle(),
      supabase
        .from("campaign_sequences")
        .select("id, day_offset, subject, body, template_id, is_enabled")
        .eq("campaign_id", id)
        .eq("org_id", orgId)
        .order("day_offset", { ascending: true }),
      supabase
        .from("email_templates")
        .select("id, name, subject, body")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false }),
      supabase
        .from("campaign_leads")
        .select(
          "id, lead_id, status, leads(full_name, business_email, email_verification_status, is_demo)",
        )
        .eq("campaign_id", id)
        .eq("org_id", orgId),
      supabase
        .from("campaign_emails")
        .select(
          "id, subject, status, scheduled_at, sent_at, error, is_demo, provider, lead_id",
        )
        .eq("campaign_id", id)
        .eq("org_id", orgId)
        .order("scheduled_at", { ascending: true })
        .limit(200),
      supabase
        .from("leads")
        .select(
          "id, full_name, company_name, business_email, email_verification_status, is_demo",
        )
        .eq("org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(300),
    ]);

  if (error) throw new Error(error.message);
  if (!campaign) notFound();

  const enrolled = (enrollments ?? []).map((row) => {
    const lead = normalizeRelation(row.leads);
    return {
      id: row.id as string,
      leadId: row.lead_id as string,
      status: row.status as string,
      fullName: (lead?.full_name as string | null) ?? "Unnamed lead",
      businessEmail: (lead?.business_email as string | null) ?? null,
      verification: (lead?.email_verification_status as string | null) ?? "unknown",
      isDemo: Boolean(lead?.is_demo),
    };
  });
  const enrolledIds = new Set(enrolled.map((row) => row.leadId));

  return (
    <>
      <PageHeading
        title={campaign.name as string}
        description={`Status: ${campaign.status}. Sequence scheduling and delivery are separate, explicitly authorized steps.`}
      />
      <CampaignDetail
        campaign={{
          id: campaign.id as string,
          name: campaign.name as string,
          status: campaign.status as string,
          dailySendLimit: Number(campaign.daily_send_limit ?? 0),
          sendingWindowStart: String(campaign.sending_window_start ?? "09:00").slice(0, 5),
          sendingWindowEnd: String(campaign.sending_window_end ?? "17:00").slice(0, 5),
          timezone: (campaign.timezone as string | null) ?? "UTC",
          requiresVerifiedEmail: Boolean(campaign.requires_verified_email),
          approvedAt: (campaign.approved_at as string | null) ?? null,
          reviewNotes: (campaign.review_notes as string | null) ?? null,
        }}
        sequences={(sequences ?? []).map((sequence) => ({
          id: sequence.id as string,
          dayOffset: Number(sequence.day_offset ?? 0),
          subject: (sequence.subject as string | null) ?? null,
          body: (sequence.body as string | null) ?? null,
          templateId: (sequence.template_id as string | null) ?? null,
          isEnabled: Boolean(sequence.is_enabled),
        }))}
        templates={(templates ?? []).map((template) => ({
          id: template.id as string,
          name: template.name as string,
          subject: template.subject as string,
          body: template.body as string,
        }))}
        enrolled={enrolled}
        availableLeads={(leads ?? [])
          .filter((lead) => !enrolledIds.has(lead.id as string))
          .map((lead) => ({
            id: lead.id as string,
            fullName: (lead.full_name as string | null) ?? "Unnamed lead",
            companyName: (lead.company_name as string | null) ?? null,
            businessEmail: (lead.business_email as string | null) ?? null,
            verification: (lead.email_verification_status as string | null) ?? "unknown",
            isDemo: Boolean(lead.is_demo),
          }))}
        emails={(emails ?? []).map((email) => ({
          id: email.id as string,
          subject: email.subject as string,
          status: email.status as string,
          scheduledAt: (email.scheduled_at as string | null) ?? null,
          sentAt: (email.sent_at as string | null) ?? null,
          error: (email.error as string | null) ?? null,
          isDemo: Boolean(email.is_demo),
          provider: (email.provider as string | null) ?? null,
        }))}
        canManage={hasPermission(role, "campaigns:manage")}
        canApprove={hasPermission(role, "campaigns:approve")}
      />
    </>
  );
}
