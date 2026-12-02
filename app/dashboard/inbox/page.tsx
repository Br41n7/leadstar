import { PageHeading } from "@/components/dashboard/page-heading";
import { InboxWorkspace } from "@/components/dashboard/inbox-workspace";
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

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ conversation?: string }>;
}) {
  const { conversation: requestedId } = await searchParams;
  const { supabase, orgId, role } = await getAuthContext("inbox:read");
  const canReply = hasPermission(role, "inbox:reply");
  const canClassify = hasPermission(role, "inbox:classify");
  const demoMode = isDemoProviderMode();

  const { data: conversations, error } = await supabase
    .from("conversations")
    .select(
      "id, subject, status, last_message_at, lead_id, leads(full_name, company_name, business_email, is_demo)",
    )
    .eq("org_id", orgId)
    .order("last_message_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);

  const selectedId =
    requestedId && conversations?.some((item) => item.id === requestedId)
      ? requestedId
      : (conversations?.[0]?.id ?? null);

  const [messagesResult, draftsResult] = selectedId
    ? await Promise.all([
        supabase
          .from("conversation_messages")
          .select(
            "id, direction, body, classification, classification_confidence, classification_source, provider_message_id, sent_at, created_at, provider, is_demo",
          )
          .eq("org_id", orgId)
          .eq("conversation_id", selectedId)
          .order("created_at", { ascending: true })
          .limit(200),
        supabase
          .from("reply_drafts")
          .select(
            "id, subject, body, status, is_demo, provider, model, created_at, approved_at, sent_message_id",
          )
          .eq("org_id", orgId)
          .eq("conversation_id", selectedId)
          .order("created_at", { ascending: false })
          .limit(20),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];
  if (messagesResult.error) throw new Error(messagesResult.error.message);
  if (draftsResult.error) throw new Error(draftsResult.error.message);

  const demoLeads = demoMode
    ? (
        await supabase
          .from("leads")
          .select("id, full_name, company_name, business_email")
          .eq("org_id", orgId)
          .eq("is_demo", true)
          .order("created_at", { ascending: false })
          .limit(50)
      ).data ?? []
    : [];

  return (
    <>
      <PageHeading
        title="Inbox"
        description="Inbound replies are classified automatically. AI reply drafts always require human review and an explicit send."
      />
      <InboxWorkspace
        conversations={(conversations ?? []).map((conversation) => {
          const lead = normalizeRelation<LeadRelation>(
            conversation.leads as LeadRelation | LeadRelation[] | null,
          );
          return {
            id: conversation.id as string,
            subject: (conversation.subject as string | null) ?? null,
            status: conversation.status as string,
            lastMessageAt: conversation.last_message_at as string,
            leadName: lead?.full_name ?? "Unknown lead",
            companyName: lead?.company_name ?? null,
            email: lead?.business_email ?? null,
            isDemo: Boolean(lead?.is_demo),
          };
        })}
        selectedConversationId={selectedId}
        messages={(messagesResult.data ?? []).map((message) => ({
          id: message.id as string,
          direction: message.direction as "inbound" | "outbound",
          body: message.body as string,
          classification: (message.classification as string | null) ?? null,
          confidence: (message.classification_confidence as number | null) ?? null,
          source: (message.classification_source as string | null) ?? null,
          createdAt: message.created_at as string,
          provider: (message.provider as string | null) ?? null,
          isDemo: Boolean(message.is_demo),
        }))}
        drafts={(draftsResult.data ?? []).map((draft) => ({
          id: draft.id as string,
          subject: (draft.subject as string | null) ?? "",
          body: draft.body as string,
          status: draft.status as string,
          isDemo: Boolean(draft.is_demo),
          provider: (draft.provider as string | null) ?? null,
          model: (draft.model as string | null) ?? null,
          createdAt: draft.created_at as string,
          approvedAt: (draft.approved_at as string | null) ?? null,
        }))}
        demoLeads={(demoLeads ?? []).map((lead) => ({
          id: lead.id as string,
          name: (lead.full_name as string | null) ?? "Demo lead",
          companyName: (lead.company_name as string | null) ?? null,
          email: (lead.business_email as string | null) ?? null,
        }))}
        canReply={canReply}
        canClassify={canClassify}
        demoMode={demoMode}
      />
    </>
  );
}
