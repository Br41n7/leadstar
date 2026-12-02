import type { SupabaseClient } from "@supabase/supabase-js";
import {
  escapeLikePattern,
  normalizeEmail,
} from "../phase3/suppression";
import { sanitizeBody, sanitizeSubject } from "../phase3/outreach";

export type InboundMessageInput = {
  orgId: string;
  conversationId?: string | null;
  leadId?: string | null;
  subject?: string | null;
  body: string;
  provider?: string | null;
  providerMessageId?: string | null;
  isDemo?: boolean;
};

export type InboundMessageResult = {
  conversationId: string;
  messageId: string;
  leadId: string | null;
  duplicate: boolean;
};

export type LeadLookupRow = {
  id: string;
  full_name: string;
  first_name: string | null;
  job_title: string | null;
  company_name: string | null;
  industry: string | null;
  business_email: string | null;
  is_demo: boolean;
  status: string;
};

export async function findLeadByEmail(
  db: SupabaseClient,
  orgId: string,
  email: string,
): Promise<LeadLookupRow | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const { data, error } = await db
    .from("leads")
    .select(
      "id, full_name, first_name, job_title, company_name, industry, business_email, is_demo, status",
    )
    .eq("org_id", orgId)
    .ilike("business_email", escapeLikePattern(normalized))
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as LeadLookupRow | null) ?? null;
}

async function resolveConversation(
  db: SupabaseClient,
  input: InboundMessageInput,
): Promise<{ id: string; leadId: string | null; subject: string | null }> {
  if (input.conversationId) {
    const { data, error } = await db
      .from("conversations")
      .select("id, lead_id, subject")
      .eq("id", input.conversationId)
      .eq("org_id", input.orgId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Conversation not found in organization");
    return {
      id: data.id as string,
      leadId: (data.lead_id as string | null) ?? null,
      subject: (data.subject as string | null) ?? null,
    };
  }

  if (!input.leadId) {
    throw new Error("An inbound message needs a conversation or lead");
  }

  const { data: existing, error: existingError } = await db
    .from("conversations")
    .select("id, lead_id, subject")
    .eq("org_id", input.orgId)
    .eq("lead_id", input.leadId)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (existing) {
    return {
      id: existing.id as string,
      leadId: (existing.lead_id as string | null) ?? null,
      subject: (existing.subject as string | null) ?? null,
    };
  }

  const subject = sanitizeSubject(input.subject ?? "") || null;
  const { data: created, error: createError } = await db
    .from("conversations")
    .insert({
      org_id: input.orgId,
      lead_id: input.leadId,
      subject,
      status: "open",
      last_message_at: new Date().toISOString(),
    })
    .select("id, lead_id, subject")
    .single();

  if (createError?.code === "23505") {
    const { data: raced, error: racedError } = await db
      .from("conversations")
      .select("id, lead_id, subject")
      .eq("org_id", input.orgId)
      .eq("lead_id", input.leadId)
      .maybeSingle();
    if (racedError) throw new Error(racedError.message);
    if (!raced) throw new Error("Could not load the conversation");
    return {
      id: raced.id as string,
      leadId: (raced.lead_id as string | null) ?? null,
      subject: (raced.subject as string | null) ?? null,
    };
  }
  if (createError) throw new Error(createError.message);
  if (!created) throw new Error("Could not create a conversation");
  return {
    id: created.id as string,
    leadId: (created.lead_id as string | null) ?? null,
    subject: (created.subject as string | null) ?? null,
  };
}

/**
 * Stores one inbound reply, reusing the conversation for the lead and
 * deduplicating on the provider message id. This function never sends anything.
 */
export async function recordInboundMessage(
  db: SupabaseClient,
  input: InboundMessageInput,
): Promise<InboundMessageResult> {
  const body = sanitizeBody(input.body);
  if (!body.trim()) throw new Error("Inbound message body is empty");
  const provider = input.provider?.trim() || null;
  const providerMessageId = input.providerMessageId?.trim() || null;

  if (provider && providerMessageId) {
    const { data: existing, error } = await db
      .from("conversation_messages")
      .select("id, conversation_id")
      .eq("org_id", input.orgId)
      .eq("provider", provider)
      .eq("provider_message_id", providerMessageId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (existing) {
      const { data: conversation } = await db
        .from("conversations")
        .select("lead_id")
        .eq("id", existing.conversation_id)
        .eq("org_id", input.orgId)
        .maybeSingle();
      return {
        conversationId: existing.conversation_id as string,
        messageId: existing.id as string,
        leadId: (conversation?.lead_id as string | null) ?? null,
        duplicate: true,
      };
    }
  }

  const conversation = await resolveConversation(db, input);
  const now = new Date().toISOString();

  const { data: message, error: insertError } = await db
    .from("conversation_messages")
    .insert({
      org_id: input.orgId,
      conversation_id: conversation.id,
      direction: "inbound",
      body,
      provider,
      provider_message_id: providerMessageId,
      is_demo: Boolean(input.isDemo),
    })
    .select("id")
    .single();
  if (insertError) throw new Error(insertError.message);
  if (!message) throw new Error("Could not record the inbound message");

  const subject = sanitizeSubject(input.subject ?? "") || conversation.subject || null;
  const { error: updateError } = await db
    .from("conversations")
    .update({
      subject,
      status: "open",
      last_message_at: now,
    })
    .eq("id", conversation.id)
    .eq("org_id", input.orgId);
  if (updateError) throw new Error(updateError.message);

  return {
    conversationId: conversation.id,
    messageId: message.id as string,
    leadId: conversation.leadId,
    duplicate: false,
  };
}
