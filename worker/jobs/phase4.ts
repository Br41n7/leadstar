import {
  classifyReply,
  isReplyClassification,
  leadStatusForReply,
  shouldDraftReply,
  type ReplyClassification,
} from "../../lib/phase4/classification";
import {
  generateReplyDraft,
  type ReplyBusinessContext,
  type ReplyLeadContext,
} from "../../lib/phase4/replies";
import {
  escapeLikePattern,
  normalizeEmail,
} from "../../lib/phase3/suppression";
import { getProvider } from "../../lib/providers";
import type { AIProvider } from "../../lib/providers/types";
import type { JobContext, JobEnvelope, JobQueue, JobType } from "../../lib/queue/types";
import { createAdminClient } from "../../lib/supabase/admin";
import { updateJobStatus } from "../job-status";

export const PHASE4_JOB_TYPES = [
  "reply_classification",
  "reply_processing",
] as const satisfies readonly JobType[];

type Db = ReturnType<typeof createAdminClient>;
type Progress = (progress: number, message?: string) => Promise<void>;

type LeadRow = {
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function requiredString(payload: Record<string, unknown>, key: string): string {
  const value = payload[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing ${key} in job payload`);
  }
  return value;
}

function optionalString(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key];
  return typeof value === "string" && value.trim() ? value : null;
}

function databaseJobId(job: JobEnvelope): string {
  const value = job.payload.backgroundJobId;
  return typeof value === "string" && value ? value : job.id;
}

function isDemoAi(ai: AIProvider): boolean {
  return (ai as { provider?: string }).provider === "demo";
}

async function runTracked<T>(
  job: JobEnvelope,
  context: JobContext,
  work: (progress: Progress) => Promise<T>,
): Promise<T> {
  const dbJobId = databaseJobId(job);
  let progressValue = 5;
  const progress: Progress = async (value, message) => {
    progressValue = Math.max(0, Math.min(100, Math.round(value)));
    await context.updateProgress(progressValue, message);
  };

  await updateJobStatus(dbJobId, "active", progressValue, {
    attempts: context.attempt,
  });

  try {
    const result = await work(progress);
    await progress(100, "completed");
    await updateJobStatus(dbJobId, "completed", 100, {
      result,
      attempts: context.attempt,
    });
    return result;
  } catch (error) {
    await updateJobStatus(dbJobId, "failed", progressValue, {
      error: errorMessage(error),
      attempts: context.attempt,
    });
    throw error;
  }
}

async function recordUsage(input: {
  orgId: string;
  provider: string;
  operation: string;
  units?: number;
  success?: boolean;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const { error } = await createAdminClient().from("provider_usage").insert({
      org_id: input.orgId,
      provider: input.provider,
      operation: input.operation,
      units: input.units ?? 1,
      unit: "request",
      cost_amount: 0,
      success: input.success ?? true,
      metadata: input.metadata ?? {},
    });
    if (error) {
      console.error(
        JSON.stringify({
          level: "warn",
          scope: "worker",
          message: "provider_usage_write_failed",
          error: error.message,
        }),
      );
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "warn",
        scope: "worker",
        message: "provider_usage_write_failed",
        error: errorMessage(error),
      }),
    );
  }
}

async function audit(input: {
  orgId: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
}): Promise<void> {
  try {
    const { error } = await createAdminClient().from("audit_logs").insert({
      org_id: input.orgId,
      actor_user_id: input.actorUserId,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId,
      metadata: input.metadata,
    });
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "warn",
        scope: "worker",
        message: "audit_write_failed",
        action: input.action,
        error: errorMessage(error),
      }),
    );
  }
}

function toLeadContext(lead: LeadRow): ReplyLeadContext {
  return {
    fullName: String(lead.full_name ?? "there"),
    firstName: lead.first_name,
    jobTitle: lead.job_title,
    companyName: lead.company_name,
    industry: lead.industry,
    isDemo: Boolean(lead.is_demo),
  };
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean)
    .slice(0, 20);
}

async function businessContext(
  db: Db,
  orgId: string,
): Promise<ReplyBusinessContext | null> {
  const { data } = await db
    .from("business_profiles")
    .select("name, description, value_propositions")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return {
    name: String(data.name ?? ""),
    description: typeof data.description === "string" ? data.description : null,
    valuePropositions: asStringArray(data.value_propositions),
  };
}

async function loadLead(db: Db, orgId: string, leadId: string): Promise<LeadRow> {
  const { data, error } = await db
    .from("leads")
    .select(
      "id, full_name, first_name, job_title, company_name, industry, business_email, is_demo, status",
    )
    .eq("id", leadId)
    .eq("org_id", orgId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Lead not found in organization");
  return data as LeadRow;
}

async function applyReplyUnsubscribe(
  db: Db,
  input: {
    orgId: string;
    lead: LeadRow;
    conversationId: string;
    messageId: string;
  },
): Promise<void> {
  const email = normalizeEmail(input.lead.business_email);
  if (!email) return;

  const { data: existing, error: existingError } = await db
    .from("suppression_lists")
    .select("id")
    .eq("org_id", input.orgId)
    .ilike("email", escapeLikePattern(email))
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (!existing) {
    const { error } = await db.from("suppression_lists").insert({
      org_id: input.orgId,
      email,
      reason: "unsubscribe",
    });
    if (error) throw new Error(error.message);
  }

  const { error: recordError } = await db.from("unsubscribe_records").insert({
    org_id: input.orgId,
    email,
    reason: "reply_unsubscribe",
    token: `reply:${input.messageId}`,
  });
  // A duplicate token means this message was already processed. Treat it as a
  // success instead of failing the job.
  if (recordError && recordError.code !== "23505") {
    throw new Error(recordError.message);
  }

  await db
    .from("leads")
    .update({ status: "unsubscribed" })
    .eq("org_id", input.orgId)
    .eq("id", input.lead.id);

  await db
    .from("conversations")
    .update({ status: "closed" })
    .eq("org_id", input.orgId)
    .eq("id", input.conversationId);

  await db
    .from("campaign_emails")
    .update({ status: "cancelled", error: "Recipient opted out by reply" })
    .eq("org_id", input.orgId)
    .eq("lead_id", input.lead.id)
    .in("status", ["queued", "scheduled"]);

  await db
    .from("campaign_leads")
    .update({ status: "suppressed" })
    .eq("org_id", input.orgId)
    .eq("lead_id", input.lead.id)
    .in("status", ["pending", "active"]);
}

async function handleReplyClassification(
  job: JobEnvelope,
  context: JobContext,
): Promise<unknown> {
  return runTracked(job, context, async (progress) => {
    const db = createAdminClient();
    const messageId = requiredString(job.payload, "messageId");

    const { data: message, error: messageError } = await db
      .from("conversation_messages")
      .select(
        "id, conversation_id, direction, body, classification, provider_message_id, is_demo",
      )
      .eq("id", messageId)
      .eq("org_id", job.orgId)
      .maybeSingle();
    if (messageError) throw new Error(messageError.message);
    if (!message) throw new Error("Inbound message not found in organization");
    if (message.direction !== "inbound") {
      throw new Error("Only inbound messages can be classified");
    }

    const { data: conversation, error: conversationError } = await db
      .from("conversations")
      .select("id, lead_id, subject, status")
      .eq("id", message.conversation_id)
      .eq("org_id", job.orgId)
      .maybeSingle();
    if (conversationError) throw new Error(conversationError.message);
    if (!conversation) throw new Error("Conversation not found in organization");

    const lead = await loadLead(db, job.orgId, String(conversation.lead_id));
    await progress(25, "classifying reply");

    const ai = getProvider("ai");
    const result = await classifyReply({
      subject: conversation.subject as string | null,
      body: String(message.body ?? ""),
      leadName: lead.full_name,
      companyName: lead.company_name,
      ai,
      isDemoAi: isDemoAi(ai),
    });

    await progress(60, "saving classification");
    const { error: updateError } = await db
      .from("conversation_messages")
      .update({
        classification: result.classification,
        classification_confidence: result.confidence,
        classification_source: result.source,
        classified_at: new Date().toISOString(),
      })
      .eq("id", messageId)
      .eq("org_id", job.orgId);
    if (updateError) throw new Error(updateError.message);

    await recordUsage({
      orgId: job.orgId,
      provider: result.provider,
      operation: "reply_classification",
      metadata: {
        messageId,
        classification: result.classification,
        confidence: result.confidence,
        isDemo: result.isDemo,
      },
    });

    await audit({
      orgId: job.orgId,
      actorUserId: null,
      action: "reply.classified",
      entityType: "conversation_message",
      entityId: messageId,
      metadata: {
        classification: result.classification,
        confidence: result.confidence,
        source: result.source,
        rationale: result.rationale,
        isDemo: result.isDemo,
      },
    });

    let draftId: string | null = null;
    let unsubscribed = false;

    if (result.classification === "unsubscribe") {
      await applyReplyUnsubscribe(db, {
        orgId: job.orgId,
        lead,
        conversationId: String(conversation.id),
        messageId,
      });
      unsubscribed = true;
      await audit({
        orgId: job.orgId,
        actorUserId: null,
        action: "reply.unsubscribed",
        entityType: "lead",
        entityId: lead.id,
        metadata: { email: normalizeEmail(lead.business_email), messageId },
      });
    } else {
      const status = leadStatusForReply(result.classification);
      if (status && lead.status !== "meeting_booked" && lead.status !== "unsubscribed") {
        await db
          .from("leads")
          .update({ status })
          .eq("org_id", job.orgId)
          .eq("id", lead.id);
      }

      if (shouldDraftReply(result.classification)) {
        await progress(75, "preparing a suggested reply");
        const { data: existingDraft, error: draftLookupError } = await db
          .from("reply_drafts")
          .select("id")
          .eq("org_id", job.orgId)
          .eq("source_message_id", messageId)
          .in("status", ["draft", "approved", "sent"])
          .limit(1)
          .maybeSingle();
        if (draftLookupError) throw new Error(draftLookupError.message);

        if (!existingDraft) {
          const draft = await generateReplyDraft({
            classification: result.classification,
            inboundSubject: conversation.subject as string | null,
            inboundBody: String(message.body ?? ""),
            lead: toLeadContext(lead),
            business: await businessContext(db, job.orgId),
            ai,
            isDemoAi: isDemoAi(ai),
          });

          const { data: saved, error: saveError } = await db
            .from("reply_drafts")
            .insert({
              org_id: job.orgId,
              conversation_id: conversation.id,
              source_message_id: messageId,
              subject: draft.subject,
              body: draft.body,
              status: "draft",
              provider: draft.provider,
              model: draft.model,
              is_demo: draft.isDemo,
              created_by: null,
            })
            .select("id")
            .single();
          if (saveError) throw new Error(saveError.message);
          draftId = (saved?.id as string | undefined) ?? null;

          await recordUsage({
            orgId: job.orgId,
            provider: draft.provider,
            operation: "reply_draft_generation",
            metadata: {
              messageId,
              classification: result.classification,
              isDemo: draft.isDemo,
            },
          });
          await audit({
            orgId: job.orgId,
            actorUserId: null,
            action: "reply.draft_created",
            entityType: "reply_draft",
            entityId: draftId,
            metadata: {
              messageId,
              classification: result.classification,
              isDemo: draft.isDemo,
            },
          });
        }
      }
    }

    return {
      messageId,
      classification: result.classification,
      confidence: result.confidence,
      draftId,
      unsubscribed,
      isDemo: result.isDemo,
    };
  });
}

async function handleReplyProcessing(
  job: JobEnvelope,
  context: JobContext,
): Promise<unknown> {
  return runTracked(job, context, async (progress) => {
    const db = createAdminClient();
    const conversationId = requiredString(job.payload, "conversationId");
    const sourceMessageId = optionalString(job.payload, "sourceMessageId");
    const instructions = optionalString(job.payload, "instructions");
    const createdBy = optionalString(job.payload, "createdBy");

    const { data: conversation, error: conversationError } = await db
      .from("conversations")
      .select("id, lead_id, subject")
      .eq("id", conversationId)
      .eq("org_id", job.orgId)
      .maybeSingle();
    if (conversationError) throw new Error(conversationError.message);
    if (!conversation) throw new Error("Conversation not found in organization");

    const lead = await loadLead(db, job.orgId, String(conversation.lead_id));
    await progress(25, "loading the inbound message");

    let messageQuery = db
      .from("conversation_messages")
      .select("id, body, classification")
      .eq("org_id", job.orgId)
      .eq("conversation_id", conversationId);
    if (sourceMessageId) {
      messageQuery = messageQuery.eq("id", sourceMessageId);
    } else {
      messageQuery = messageQuery
        .eq("direction", "inbound")
        .order("created_at", { ascending: false });
    }
    const { data: source, error: sourceError } = await messageQuery
      .limit(1)
      .maybeSingle();
    if (sourceError) throw new Error(sourceError.message);
    if (!source) throw new Error("No inbound message found for this conversation");

    const classification: ReplyClassification = isReplyClassification(
      source.classification,
    )
      ? source.classification
      : "other";

    const ai = getProvider("ai");
    await progress(55, "drafting a reply");
    const draft = await generateReplyDraft({
      classification,
      inboundSubject: conversation.subject as string | null,
      inboundBody: String(source.body ?? ""),
      lead: toLeadContext(lead),
      business: await businessContext(db, job.orgId),
      instructions,
      ai,
      isDemoAi: isDemoAi(ai),
    });

    const { data: saved, error: saveError } = await db
      .from("reply_drafts")
      .insert({
        org_id: job.orgId,
        conversation_id: conversationId,
        source_message_id: source.id,
        subject: draft.subject,
        body: draft.body,
        status: "draft",
        provider: draft.provider,
        model: draft.model,
        is_demo: draft.isDemo,
        created_by: createdBy,
      })
      .select("id")
      .single();
    if (saveError) throw new Error(saveError.message);

    await recordUsage({
      orgId: job.orgId,
      provider: draft.provider,
      operation: "reply_draft_generation",
      metadata: {
        conversationId,
        sourceMessageId: source.id,
        classification,
        isDemo: draft.isDemo,
      },
    });
    await audit({
      orgId: job.orgId,
      actorUserId: createdBy,
      action: "reply.draft_created",
      entityType: "reply_draft",
      entityId: (saved?.id as string | undefined) ?? null,
      metadata: { conversationId, sourceMessageId: source.id, classification },
    });

    return {
      draftId: (saved?.id as string | undefined) ?? null,
      conversationId,
      classification,
      isDemo: draft.isDemo,
    };
  });
}

export function registerPhase4Handlers(queue: JobQueue): void {
  queue.registerHandler("reply_classification", handleReplyClassification);
  queue.registerHandler("reply_processing", handleReplyProcessing);
}
