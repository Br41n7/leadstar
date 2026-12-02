import { PageHeading } from "@/components/dashboard/page-heading";
import { MeetingsWorkspace } from "@/components/dashboard/meetings-workspace";
import { getAuthContext } from "@/lib/auth";
import { isDemoProviderMode } from "@/lib/providers";
import { hasPermission } from "@/lib/rbac";
import { normalizeRelation } from "@/lib/relations";

export const dynamic = "force-dynamic";

type LeadRelation = {
  full_name: string | null;
  company_name: string | null;
  business_email: string | null;
  is_demo: boolean | null;
};

export default async function MeetingsPage({
  searchParams,
}: {
  searchParams: Promise<{ conversation?: string }>;
}) {
  const { conversation: requestedConversation } = await searchParams;
  const { supabase, orgId, role } = await getAuthContext("meetings:manage");
  const canManage = hasPermission(role, "meetings:manage");
  const demoMode = isDemoProviderMode();

  const [meetingsResult, leadsResult, conversationsResult] = await Promise.all([
    supabase
      .from("meetings")
      .select(
        "id, title, starts_at, ends_at, timezone, status, provider, provider_event_id, is_demo, notes, created_at, confirmed_at, cancelled_at, leads(full_name, company_name, business_email, is_demo)",
      )
      .eq("org_id", orgId)
      .order("starts_at", { ascending: true })
      .limit(200),
    supabase
      .from("leads")
      .select("id, full_name, company_name, business_email, is_demo, status")
      .eq("org_id", orgId)
      .neq("status", "unsubscribed")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("conversations")
      .select("id, lead_id")
      .eq("org_id", orgId)
      .limit(500),
  ]);
  if (meetingsResult.error) throw new Error(meetingsResult.error.message);
  if (leadsResult.error) throw new Error(leadsResult.error.message);
  if (conversationsResult.error) {
    throw new Error(conversationsResult.error.message);
  }

  const conversationByLead = new Map<string, string>();
  for (const conversation of conversationsResult.data ?? []) {
    conversationByLead.set(
      conversation.lead_id as string,
      conversation.id as string,
    );
  }

  const targets = (leadsResult.data ?? []).map((lead) => {
    const leadId = lead.id as string;
    const conversationId = conversationByLead.get(leadId) ?? null;
    const label = (lead.full_name as string | null) ?? "Unknown lead";
    return {
      key: conversationId ? `conversation:${conversationId}` : `lead:${leadId}`,
      leadId,
      conversationId,
      name: label,
      companyName: (lead.company_name as string | null) ?? null,
      email: (lead.business_email as string | null) ?? null,
      isDemo: Boolean(lead.is_demo),
    };
  });

  const defaultTargetKey =
    (requestedConversation
      ? targets.find((target) => target.conversationId === requestedConversation)?.key
      : null) ?? targets[0]?.key ?? "";

  return (
    <>
      <PageHeading
        title="Meetings"
        description="Book calls only after an explicit confirmation. A meeting is marked confirmed only when the calendar provider itself confirms it."
      />
      <MeetingsWorkspace
        meetings={(meetingsResult.data ?? []).map((meeting) => {
          const lead = normalizeRelation<LeadRelation>(
            meeting.leads as LeadRelation | LeadRelation[] | null,
          );
          return {
            id: meeting.id as string,
            title: meeting.title as string,
            startsAt: meeting.starts_at as string,
            endsAt: meeting.ends_at as string,
            timeZone: meeting.timezone as string,
            status: meeting.status as string,
            provider: (meeting.provider as string | null) ?? null,
            providerEventId: (meeting.provider_event_id as string | null) ?? null,
            isDemo: Boolean(meeting.is_demo),
            notes: (meeting.notes as string | null) ?? null,
            leadName: lead?.full_name ?? null,
            companyName: lead?.company_name ?? null,
            email: lead?.business_email ?? null,
          };
        })}
        targets={targets}
        defaultTargetKey={defaultTargetKey}
        canManage={canManage}
        demoMode={demoMode}
      />
    </>
  );
}
