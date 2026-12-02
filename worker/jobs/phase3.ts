import { appUrl } from "../../lib/env";
import {
  canTransitionCampaign,
  dateKeyInTimeZone,
  evaluateSendEligibility,
  isWithinSendingWindow,
} from "../../lib/phase3/campaign";
import {
  appendUnsubscribeFooter,
  generateOutreachDraft,
  renderTemplate,
  rewriteOutreachDraft,
  type OutreachBusinessContext,
  type OutreachLeadContext,
  type OutreachPurpose,
  type OutreachTone,
} from "../../lib/phase3/outreach";
import {
  emailDomain,
  findSuppression,
  getUnsubscribeSecret,
  buildUnsubscribeUrl,
  type SuppressionEntry,
} from "../../lib/phase3/suppression";
import { getProvider } from "../../lib/providers";
import type { AIProvider } from "../../lib/providers/types";
import type { JobContext, JobEnvelope, JobQueue, JobType } from "../../lib/queue/types";
import { createAdminClient } from "../../lib/supabase/admin";
import { updateJobStatus } from "../job-status";

export const PHASE3_JOB_TYPES = [
  "email_generation",
  "campaign_scheduling",
  "email_delivery",
] as const satisfies readonly JobType[];

type Db = ReturnType<typeof createAdminClient>;
type Progress = (progress: number, message?: string) => Promise<void>;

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

function asNameList(value: unknown, key: "name" | "claim"): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item !== "object" || item === null) return "";
      const record = item as Record<string, unknown>;
      return typeof record[key] === "string" ? record[key].trim() : "";
    })
    .filter(Boolean)
    .slice(0, 20);
}

function toOutreachPurpose(value: unknown): OutreachPurpose {
  return value === "follow_up" ? "follow_up" : "intro";
}

function toOutreachTone(value: unknown): OutreachTone {
  return value === "friendly" || value === "direct" || value === "consultative"
    ? value
    : "professional";
}

async function handleEmailGeneration(
  job: JobEnvelope,
  context: JobContext,
): Promise<unknown> {
  return runTracked(job, context, async (progress) => {
    const db = createAdminClient();
    const leadId = requiredString(job.payload, "leadId");
    const mode = job.payload.mode === "rewrite" ? "rewrite" : "generate";
    const createdBy =
      typeof job.payload.createdBy === "string" ? job.payload.createdBy : null;

    const { data: lead, error: leadError } = await db
      .from("leads")
      .select(
        "id, first_name, last_name, full_name, job_title, company_name, industry, country, city, business_email, email_verification_status, is_demo",
      )
      .eq("id", leadId)
      .eq("org_id", job.orgId)
      .maybeSingle();
    if (leadError) throw new Error(leadError.message);
    if (!lead) throw new Error("Lead not found in organization");
    await progress(20, "loading lead context");

    const businessProfileId =
      typeof job.payload.businessProfileId === "string"
        ? job.payload.businessProfileId
        : null;
    let profileQuery = db
      .from("business_profiles")
      .select("id, name, description, products_services, value_propositions")
      .eq("org_id", job.orgId);
    if (businessProfileId) profileQuery = profileQuery.eq("id", businessProfileId);
    const { data: profile } = await profileQuery
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const business: OutreachBusinessContext | null = profile
      ? {
          name: profile.name as string,
          description: typeof profile.description === "string" ? profile.description : null,
          productsServices: asNameList(profile.products_services, "name"),
          valuePropositions: asNameList(profile.value_propositions, "claim"),
        }
      : null;

    const leadContext: OutreachLeadContext = {
      fullName: String(lead.full_name ?? ""),
      firstName: typeof lead.first_name === "string" ? lead.first_name : null,
      jobTitle: typeof lead.job_title === "string" ? lead.job_title : null,
      companyName: typeof lead.company_name === "string" ? lead.company_name : null,
      industry: typeof lead.industry === "string" ? lead.industry : null,
      country: typeof lead.country === "string" ? lead.country : null,
      city: typeof lead.city === "string" ? lead.city : null,
      email: typeof lead.business_email === "string" ? lead.business_email : null,
      emailVerified: lead.email_verification_status === "verified",
      contextSummary: null,
      isDemo: Boolean(lead.is_demo),
    };

    const ai = getProvider("ai");
    const tone = toOutreachTone(job.payload.tone);
    const instructions =
      typeof job.payload.instructions === "string"
        ? job.payload.instructions
        : null;

    let purpose = toOutreachPurpose(job.payload.purpose);
    let draft;
    let originalDraftId: string | null = null;

    if (mode === "rewrite") {
      const draftId = requiredString(job.payload, "draftId");
      const { data: original, error: originalError } = await db
        .from("email_drafts")
        .select("id, lead_id, purpose, tone, subject, body")
        .eq("id", draftId)
        .eq("org_id", job.orgId)
        .maybeSingle();
      if (originalError) throw new Error(originalError.message);
      if (!original) throw new Error("Email draft not found in organization");
      if (original.lead_id !== leadId) {
        throw new Error("Email draft does not belong to the selected lead");
      }
      originalDraftId = original.id as string;
      purpose = toOutreachPurpose(original.purpose);
      draft = await rewriteOutreachDraft({
        lead: leadContext,
        business,
        channel: "email",
        purpose,
        tone,
        instructions,
        originalSubject: String(original.subject ?? ""),
        originalBody: String(original.body ?? ""),
        ai,
        isDemoAi: isDemoAi(ai),
      });
    } else {
      draft = await generateOutreachDraft({
        lead: leadContext,
        business,
        channel: "email",
        purpose,
        tone,
        instructions,
        ai,
        isDemoAi: isDemoAi(ai),
      });
    }
    await progress(70, "saving draft");

    const { data: saved, error: saveError } = await db
      .from("email_drafts")
      .insert({
        org_id: job.orgId,
        lead_id: leadId,
        business_profile_id: profile?.id ?? null,
        campaign_id:
          typeof job.payload.campaignId === "string" ? job.payload.campaignId : null,
        sequence_id:
          typeof job.payload.sequenceId === "string" ? job.payload.sequenceId : null,
        rewritten_from_id: originalDraftId,
        channel: "email",
        purpose,
        tone,
        subject: draft.subject,
        body: draft.body,
        status: "draft",
        provider: draft.provider,
        model: draft.model,
        is_demo: draft.isDemo || Boolean(lead.is_demo),
        demo_source: draft.isDemo ? "demo-synthetic" : null,
        metadata: {
          mode,
          instructions: instructions?.slice(0, 2000) ?? null,
          lead_snapshot: {
            full_name: leadContext.fullName,
            job_title: leadContext.jobTitle,
            company_name: leadContext.companyName,
            industry: leadContext.industry,
            email_verified: leadContext.emailVerified,
          },
          business_profile_id: profile?.id ?? null,
        },
        created_by: createdBy,
      })
      .select("id")
      .single();
    if (saveError) throw new Error(saveError.message);

    await recordUsage({
      orgId: job.orgId,
      provider: draft.provider,
      operation: mode === "rewrite" ? "email_rewrite" : "email_generation",
      metadata: { leadId, draftId: saved.id, isDemo: draft.isDemo },
    });
    await audit({
      orgId: job.orgId,
      actorUserId: createdBy,
      action: mode === "rewrite" ? "email_draft.rewritten" : "email_draft.generated",
      entityType: "email_draft",
      entityId: saved.id,
      metadata: { leadId, purpose, tone, isDemo: draft.isDemo },
    });

    return {
      draftId: saved.id,
      leadId,
      isDemo: draft.isDemo,
      provider: draft.provider,
    };
  });
}

async function handleCampaignScheduling(
  job: JobEnvelope,
  context: JobContext,
): Promise<unknown> {
  return runTracked(job, context, async (progress) => {
    const db = createAdminClient();
    const campaignId = requiredString(job.payload, "campaignId");
    const createdBy =
      typeof job.payload.createdBy === "string" ? job.payload.createdBy : null;

    const { data: campaign, error: campaignError } = await db
      .from("campaigns")
      .select(
        "id, name, status, approved_at, daily_send_limit, sending_window_start, sending_window_end, timezone",
      )
      .eq("id", campaignId)
      .eq("org_id", job.orgId)
      .maybeSingle();
    if (campaignError) throw new Error(campaignError.message);
    if (!campaign) throw new Error("Campaign not found in organization");
    if (!campaign.approved_at) throw new Error("Campaign has not been approved");
    if (
      !["approved", "scheduled", "active"].includes(String(campaign.status))
    ) {
      throw new Error(`Campaign status "${campaign.status}" cannot be scheduled`);
    }
    await progress(15, "loading sequences");

    const { data: sequences, error: sequenceError } = await db
      .from("campaign_sequences")
      .select("id, day_offset, subject, body, template_id, is_enabled")
      .eq("org_id", job.orgId)
      .eq("campaign_id", campaignId)
      .eq("is_enabled", true)
      .order("day_offset", { ascending: true });
    if (sequenceError) throw new Error(sequenceError.message);
    if (!sequences?.length) throw new Error("Campaign has no enabled sequence steps");

    const templateIds = sequences
      .map((sequence) => sequence.template_id as string | null)
      .filter((id): id is string => Boolean(id));
    const templates = new Map<string, { subject: string; body: string }>();
    if (templateIds.length) {
      const { data: rows, error: templateError } = await db
        .from("email_templates")
        .select("id, subject, body")
        .eq("org_id", job.orgId)
        .in("id", templateIds);
      if (templateError) throw new Error(templateError.message);
      for (const row of rows ?? []) {
        templates.set(row.id as string, {
          subject: String(row.subject ?? ""),
          body: String(row.body ?? ""),
        });
      }
    }

    const { data: campaignLeads, error: leadError } = await db
      .from("campaign_leads")
      .select("id, lead_id")
      .eq("org_id", job.orgId)
      .eq("campaign_id", campaignId)
      .in("status", ["pending", "active"]);
    if (leadError) throw new Error(leadError.message);
    if (!campaignLeads?.length) throw new Error("Campaign has no enrolled leads");

    const leadIds = campaignLeads.map((row) => row.lead_id as string);
    const { data: leads, error: leadsError } = await db
      .from("leads")
      .select(
        "id, first_name, last_name, full_name, job_title, company_name, industry, country, city, business_email",
      )
      .eq("org_id", job.orgId)
      .in("id", leadIds);
    if (leadsError) throw new Error(leadsError.message);
    const leadById = new Map((leads ?? []).map((lead) => [lead.id as string, lead]));
    await progress(45, "building delivery schedule");

    const now = Date.now();
    const rows: Array<Record<string, unknown>> = [];
    for (const sequence of sequences) {
      const template = sequence.template_id
        ? templates.get(sequence.template_id as string)
        : undefined;
      const subjectTemplate = String(sequence.subject ?? template?.subject ?? "").trim();
      const bodyTemplate = String(sequence.body ?? template?.body ?? "").trim();
      if (!subjectTemplate || !bodyTemplate) continue;
      const dayOffset = Number(sequence.day_offset ?? 0);
      const scheduledAt = new Date(
        now + Math.max(0, dayOffset) * 24 * 60 * 60 * 1000,
      ).toISOString();

      for (const campaignLead of campaignLeads) {
        const lead = leadById.get(campaignLead.lead_id as string);
        if (!lead) continue;
        const values = {
          first_name: (lead.first_name as string | null) ?? null,
          last_name: (lead.last_name as string | null) ?? null,
          full_name: (lead.full_name as string | null) ?? null,
          company: (lead.company_name as string | null) ?? null,
          job_title: (lead.job_title as string | null) ?? null,
          industry: (lead.industry as string | null) ?? null,
          country: (lead.country as string | null) ?? null,
          city: (lead.city as string | null) ?? null,
        };
        const subject = renderTemplate(subjectTemplate, values).trim();
        const body = renderTemplate(bodyTemplate, values).trim();
        if (!subject || !body) continue;
        rows.push({
          org_id: job.orgId,
          campaign_id: campaignId,
          campaign_lead_id: campaignLead.id,
          sequence_id: sequence.id,
          lead_id: lead.id,
          status: "scheduled",
          subject,
          body,
          scheduled_at: scheduledAt,
          dedupe_key: `campaign_email:${campaignId}:${sequence.id}:${lead.id}`,
        });
      }
    }
    if (!rows.length) {
      throw new Error("Campaign sequences produced no deliverable emails");
    }

    const { error: upsertError } = await db
      .from("campaign_emails")
      .upsert(rows, { onConflict: "dedupe_key", ignoreDuplicates: true });
    if (upsertError) throw new Error(upsertError.message);
    await progress(80, "saving schedule");

    if (canTransitionCampaign(String(campaign.status), "scheduled")) {
      const { error: updateError } = await db
        .from("campaigns")
        .update({ status: "scheduled" })
        .eq("id", campaignId)
        .eq("org_id", job.orgId);
      if (updateError) throw new Error(updateError.message);
    }

    await audit({
      orgId: job.orgId,
      actorUserId: createdBy,
      action: "campaign.scheduled",
      entityType: "campaign",
      entityId: campaignId,
      metadata: { emails: rows.length, sequences: sequences.length },
    });

    return {
      campaignId,
      scheduledEmails: rows.length,
      sequences: sequences.length,
      leads: campaignLeads.length,
    };
  });
}

async function suppressionEntriesFor(
  db: Db,
  orgId: string,
  email: string,
): Promise<SuppressionEntry[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];
  const domain = emailDomain(normalized);

  // Suppression rows are written normalized (lowercase), so equality lookups
  // avoid LIKE-wildcard surprises from email local parts that contain "_" or "%".
  const emailQuery = db
    .from("suppression_lists")
    .select("email, domain, reason")
    .eq("org_id", orgId)
    .eq("email", normalized)
    .limit(1);
  const domainQuery = domain
    ? db
        .from("suppression_lists")
        .select("email, domain, reason")
        .eq("org_id", orgId)
        .eq("domain", domain)
        .limit(1)
    : null;
  const unsubscribeQuery = db
    .from("unsubscribe_records")
    .select("email")
    .eq("org_id", orgId)
    .eq("email", normalized)
    .limit(1);

  const [byEmail, byDomain, unsubscribed] = await Promise.all([
    emailQuery,
    domainQuery ?? Promise.resolve({ data: [], error: null }),
    unsubscribeQuery,
  ]);
  if (byEmail.error) throw new Error(byEmail.error.message);
  if (byDomain.error) throw new Error(byDomain.error.message);
  if (unsubscribed.error) throw new Error(unsubscribed.error.message);

  const entries = [...(byEmail.data ?? []), ...(byDomain.data ?? [])] as SuppressionEntry[];
  if (unsubscribed.data?.length) {
    entries.push({ email: normalized, reason: "unsubscribe" });
  }
  return entries;
}

async function handleEmailDelivery(
  job: JobEnvelope,
  context: JobContext,
): Promise<unknown> {
  return runTracked(job, context, async (progress) => {
    const db = createAdminClient();
    const campaignId = requiredString(job.payload, "campaignId");
    const createdBy =
      typeof job.payload.createdBy === "string" ? job.payload.createdBy : null;

    const { data: campaign, error: campaignError } = await db
      .from("campaigns")
      .select(
        "id, name, status, approved_at, daily_send_limit, sending_window_start, sending_window_end, timezone, requires_verified_email",
      )
      .eq("id", campaignId)
      .eq("org_id", job.orgId)
      .maybeSingle();
    if (campaignError) throw new Error(campaignError.message);
    if (!campaign) throw new Error("Campaign not found in organization");
    if (!campaign.approved_at) throw new Error("Campaign has not been approved");
    if (!["scheduled", "active"].includes(String(campaign.status))) {
      throw new Error(`Campaign status "${campaign.status}" cannot deliver email`);
    }

    const now = new Date();
    if (
      !isWithinSendingWindow({
        now,
        start: campaign.sending_window_start as string | null,
        end: campaign.sending_window_end as string | null,
        timeZone: campaign.timezone as string | null,
      })
    ) {
      return {
        campaignId,
        sent: 0,
        skipped: "outside_sending_window",
        timezone: campaign.timezone,
      };
    }

    const todayKey = dateKeyInTimeZone(now, campaign.timezone as string | null);
    const { data: sentRows, error: sentError } = await db
      .from("campaign_emails")
      .select("sent_at")
      .eq("org_id", job.orgId)
      .eq("campaign_id", campaignId)
      .not("sent_at", "is", null)
      .gte("sent_at", new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString());
    if (sentError) throw new Error(sentError.message);
    const sentToday = (sentRows ?? []).filter(
      (row) =>
        typeof row.sent_at === "string" &&
        dateKeyInTimeZone(new Date(row.sent_at), campaign.timezone as string | null) ===
          todayKey,
    ).length;
    const remainingQuota = Math.max(
      0,
      Number(campaign.daily_send_limit ?? 0) - sentToday,
    );
    if (remainingQuota <= 0) {
      return {
        campaignId,
        sent: 0,
        skipped: "daily_send_limit_reached",
        sentToday,
      };
    }
    await progress(15, "loading due emails");

    const { data: dueEmails, error: dueError } = await db
      .from("campaign_emails")
      .select("id, campaign_lead_id, lead_id, subject, body, dedupe_key, status, attempts")
      .eq("org_id", job.orgId)
      .eq("campaign_id", campaignId)
      .in("status", ["queued", "scheduled"])
      .lte("scheduled_at", now.toISOString())
      .order("scheduled_at", { ascending: true })
      .limit(remainingQuota);
    if (dueError) throw new Error(dueError.message);
    if (!dueEmails?.length) {
      return { campaignId, sent: 0, skipped: "nothing_due" };
    }

    const unsubscribeSecret = getUnsubscribeSecret();
    const provider = getProvider("email");
    let sent = 0;
    let failed = 0;
    let suppressed = 0;
    let skipped = 0;
    let index = 0;

    for (const email of dueEmails) {
      index += 1;
      await progress(
        15 + Math.round((index / dueEmails.length) * 70),
        `delivering ${index} of ${dueEmails.length}`,
      );

      const { data: lead, error: leadError } = await db
        .from("leads")
        .select(
          "id, business_email, status, email_verification_status, is_demo, first_name, last_name, full_name, company_name",
        )
        .eq("id", email.lead_id)
        .eq("org_id", job.orgId)
        .maybeSingle();
      if (leadError) throw new Error(leadError.message);
      if (!lead) {
        await db
          .from("campaign_emails")
          .update({ status: "failed", error: "Lead no longer exists" })
          .eq("id", email.id)
          .eq("org_id", job.orgId);
        failed += 1;
        continue;
      }

      const leadEmail = String(lead.business_email ?? "").trim();
      const entries = leadEmail
        ? await suppressionEntriesFor(db, job.orgId, leadEmail)
        : [];
      const suppression = leadEmail ? findSuppression(leadEmail, entries) : null;

      const eligibility = evaluateSendEligibility({
        campaignStatus: String(campaign.status),
        approvedAt: campaign.approved_at as string | null,
        leadStatus: String(lead.status ?? ""),
        email: leadEmail || null,
        verificationStatus: String(lead.email_verification_status ?? "unknown"),
        isDemo: Boolean(lead.is_demo),
        requiresVerifiedEmail: Boolean(campaign.requires_verified_email),
        suppressed: Boolean(suppression),
        alreadySent: ["sent", "delivered", "bounced", "complained"].includes(
          String(email.status),
        ),
      });

      if (!eligibility.ok) {
        if (eligibility.code === "already_sent") {
          skipped += 1;
          continue;
        }
        const terminalStatus =
          eligibility.code === "suppressed" || eligibility.code === "unsubscribed"
            ? "suppressed"
            : "cancelled";
        await db
          .from("campaign_emails")
          .update({
            status: terminalStatus,
            error: eligibility.reason,
            last_attempt_at: new Date().toISOString(),
          })
          .eq("id", email.id)
          .eq("org_id", job.orgId);
        if (terminalStatus === "suppressed") suppressed += 1;
        else skipped += 1;
        continue;
      }

      // Claim the row atomically so two workers cannot send the same message.
      const { data: claimed, error: claimError } = await db
        .from("campaign_emails")
        .update({
          status: "sending",
          attempts: Number(email.attempts ?? 0) + 1,
          last_attempt_at: new Date().toISOString(),
        })
        .eq("id", email.id)
        .eq("org_id", job.orgId)
        .in("status", ["queued", "scheduled"])
        .select("id")
        .maybeSingle();
      if (claimError) throw new Error(claimError.message);
      if (!claimed) {
        skipped += 1;
        continue;
      }

      try {
        const unsubscribeUrl = buildUnsubscribeUrl({
          appUrl,
          orgId: job.orgId,
          email: leadEmail,
          secret: unsubscribeSecret,
        });
        const body = appendUnsubscribeFooter(
          String(email.body ?? ""),
          unsubscribeUrl,
          Boolean(lead.is_demo),
        );
        const result = await provider.send({
          orgId: job.orgId,
          to: leadEmail,
          subject: String(email.subject ?? ""),
          text: body,
          from: process.env.EMAIL_FROM_ADDRESS || undefined,
          replyTo: process.env.EMAIL_REPLY_TO || undefined,
          idempotencyKey: String(email.dedupe_key ?? email.id),
          metadata: {
            campaignId,
            campaignEmailId: String(email.id),
          },
        });
        const sentAt = new Date().toISOString();
        const { error: updateError } = await db
          .from("campaign_emails")
          .update({
            status: "sent",
            sent_at: sentAt,
            provider: result.provider,
            provider_message_id: result.messageId,
            is_demo: result.isDemo,
            error: null,
          })
          .eq("id", email.id)
          .eq("org_id", job.orgId);
        if (updateError) throw new Error(updateError.message);

        if (email.campaign_lead_id) {
          await db
            .from("campaign_leads")
            .update({ status: "active" })
            .eq("id", email.campaign_lead_id)
            .eq("org_id", job.orgId);
        }
        await db
          .from("leads")
          .update({ status: "contacted" })
          .eq("id", lead.id)
          .eq("org_id", job.orgId)
          .eq("status", "new");

        const { error: eventError } = await db.from("email_events").insert({
          org_id: job.orgId,
          campaign_email_id: email.id,
          provider: result.provider,
          provider_event_id: result.messageId,
          event_type: "sent",
          payload: {
            campaignId,
            isDemo: result.isDemo,
            acknowledgement: result.status,
          },
          occurred_at: sentAt,
        });
        if (eventError && eventError.code !== "23505") {
          console.error(
            JSON.stringify({
              level: "warn",
              scope: "worker",
              message: "email_event_write_failed",
              error: eventError.message,
            }),
          );
        }

        await recordUsage({
          orgId: job.orgId,
          provider: result.provider,
          operation: "email_delivery",
          metadata: {
            campaignId,
            campaignEmailId: email.id,
            isDemo: result.isDemo,
          },
        });
        sent += 1;
      } catch (error) {
        const message = errorMessage(error);
        await db
          .from("campaign_emails")
          .update({ status: "failed", error: message })
          .eq("id", email.id)
          .eq("org_id", job.orgId);
        await recordUsage({
          orgId: job.orgId,
          provider: "email",
          operation: "email_delivery",
          success: false,
          metadata: { campaignId, campaignEmailId: email.id, error: message },
        });
        failed += 1;
      }
    }

    const { count: remainingCount } = await db
      .from("campaign_emails")
      .select("id", { count: "exact", head: true })
      .eq("org_id", job.orgId)
      .eq("campaign_id", campaignId)
      .in("status", ["queued", "scheduled"]);

    if (!remainingCount) {
      await db
        .from("campaigns")
        .update({ status: "completed" })
        .eq("id", campaignId)
        .eq("org_id", job.orgId)
        .in("status", ["scheduled", "active"]);
      await db
        .from("campaign_leads")
        .update({ status: "completed" })
        .eq("campaign_id", campaignId)
        .eq("org_id", job.orgId)
        .eq("status", "active");
    } else {
      await db
        .from("campaigns")
        .update({ status: "active" })
        .eq("id", campaignId)
        .eq("org_id", job.orgId)
        .eq("status", "scheduled");
    }

    await audit({
      orgId: job.orgId,
      actorUserId: createdBy,
      action: "campaign.delivery_run",
      entityType: "campaign",
      entityId: campaignId,
      metadata: { sent, failed, suppressed, skipped, remaining: remainingCount ?? 0 },
    });

    return {
      campaignId,
      sent,
      failed,
      suppressed,
      skipped,
      remaining: remainingCount ?? 0,
    };
  });
}

export function registerPhase3Handlers(queue: JobQueue): void {
  queue.registerHandler("email_generation", handleEmailGeneration);
  queue.registerHandler("campaign_scheduling", handleCampaignScheduling);
  queue.registerHandler("email_delivery", handleEmailDelivery);
}
