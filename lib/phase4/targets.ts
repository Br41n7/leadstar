import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeEmail } from "../phase3/suppression";

export type MeetingTarget = {
  leadId: string;
  conversationId: string | null;
  conversationSubject: string | null;
  leadName: string;
  companyName: string | null;
  email: string;
  isDemo: boolean;
  leadStatus: string;
};

/**
 * Resolves the lead (and optional conversation) for a meeting request. The
 * conversation, when supplied, determines the lead so a caller cannot book for
 * a lead outside that conversation.
 */
export async function resolveMeetingTarget(
  db: SupabaseClient,
  orgId: string,
  input: { leadId?: string | null; conversationId?: string | null },
): Promise<MeetingTarget | null> {
  let leadId = input.leadId ?? null;
  let conversationId: string | null = null;
  let conversationSubject: string | null = null;

  if (input.conversationId) {
    const { data: conversation, error } = await db
      .from("conversations")
      .select("id, lead_id, subject")
      .eq("id", input.conversationId)
      .eq("org_id", orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!conversation) return null;
    leadId = conversation.lead_id as string;
    conversationId = conversation.id as string;
    conversationSubject = (conversation.subject as string | null) ?? null;
  }

  if (!leadId) return null;

  const { data: lead, error: leadError } = await db
    .from("leads")
    .select(
      "id, full_name, company_name, business_email, is_demo, status",
    )
    .eq("id", leadId)
    .eq("org_id", orgId)
    .maybeSingle();
  if (leadError) throw new Error(leadError.message);
  if (!lead) return null;

  return {
    leadId: lead.id as string,
    conversationId,
    conversationSubject,
    leadName: String(lead.full_name ?? "there"),
    companyName: (lead.company_name as string | null) ?? null,
    email: normalizeEmail(lead.business_email),
    isDemo: Boolean(lead.is_demo),
    leadStatus: String(lead.status ?? ""),
  };
}
