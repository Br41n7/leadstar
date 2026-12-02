import { asObject, asStringArray } from "../../lib/phase2/json";
import {
  buildCompanySearchInput,
  isSyntheticEmail,
  scoreLead,
  type DiscoveryFilters,
} from "../../lib/phase2/discovery";
import {
  generateIcpDraft,
  type IcpProfileInput,
} from "../../lib/phase2/icp";
import {
  researchExcerpt,
  researchWebsite,
  type ResearchOutcome,
  type ResearchProfileInput,
} from "../../lib/phase2/research";
import { getProvider } from "../../lib/providers";
import type {
  AIProvider,
  CompanyRecord,
  ContactRecord,
} from "../../lib/providers/types";
import type {
  JobContext,
  JobEnvelope,
  JobQueue,
  JobType,
} from "../../lib/queue/types";
import { createAdminClient } from "../../lib/supabase/admin";
import { updateJobStatus } from "../job-status";

export const PHASE2_JOB_TYPES = [
  "website_research",
  "icp_generation",
  "lead_discovery",
  "contact_enrichment",
  "email_verification",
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
  work: (dbJobId: string, progress: Progress) => Promise<T>,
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
    const result = await work(dbJobId, progress);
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

function toResearchOutcome(row: Record<string, unknown>): ResearchOutcome {
  const extracted = asObject(row.extracted);
  const provider =
    typeof extracted.provider === "string"
      ? extracted.provider
      : extracted.mode === "demo-synthetic"
        ? "demo"
        : "unknown";
  return {
    title: typeof row.title === "string" ? row.title : null,
    summary: typeof row.content_summary === "string" ? row.content_summary : "",
    extracted,
    sourceUrl: typeof row.source_url === "string" ? row.source_url : null,
    isDemo: extracted.mode === "demo-synthetic",
    provider,
  };
}

async function handleWebsiteResearch(
  job: JobEnvelope,
  context: JobContext,
): Promise<unknown> {
  return runTracked(job, context, async (_dbJobId, progress) => {
    const db = createAdminClient();
    const profileId = requiredString(job.payload, "businessProfileId");
    const { data: profile, error: profileError } = await db
      .from("business_profiles")
      .select(
        "id, name, website, description, products_services, target_regions, value_propositions",
      )
      .eq("id", profileId)
      .eq("org_id", job.orgId)
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (!profile) throw new Error("Business profile not found in organization");

    const { data: researchRow, error: researchError } = await db
      .from("business_research")
      .insert({
        org_id: job.orgId,
        business_profile_id: profileId,
        source_url: profile.website,
        title: null,
        content_summary: null,
        status: "analyzing",
      })
      .select("id")
      .single();
    if (researchError) throw new Error(researchError.message);

    await db
      .from("business_profiles")
      .update({ status: "analyzing" })
      .eq("id", profileId);
    await progress(25, "researching website");

    try {
      const ai = getProvider("ai");
      const outcome = await researchWebsite({
        profile: profile as ResearchProfileInput,
        ai,
        isDemoAi: isDemoAi(ai),
      });
      await progress(75, "saving research");

      const { error: completeError } = await db
        .from("business_research")
        .update({
          title: outcome.title,
          content_summary: outcome.summary,
          extracted: outcome.extracted,
          status: "completed",
          error: null,
        })
        .eq("id", researchRow.id);
      if (completeError) throw new Error(completeError.message);

      await db
        .from("business_profiles")
        .update({ status: "completed" })
        .eq("id", profileId);
      await recordUsage({
        orgId: job.orgId,
        provider: outcome.provider,
        operation: "website_research",
        metadata: { businessProfileId: profileId, researchId: researchRow.id, isDemo: outcome.isDemo },
      });

      const result = {
        businessProfileId: profileId,
        researchId: researchRow.id,
        isDemo: outcome.isDemo,
        sourceUrl: outcome.sourceUrl,
        excerpt: researchExcerpt(outcome),
      };
      await audit({
        orgId: job.orgId,
        actorUserId:
          typeof job.payload.createdBy === "string" ? job.payload.createdBy : null,
        action: "business_research.completed",
        entityType: "business_research",
        entityId: researchRow.id,
        metadata: { businessProfileId: profileId, isDemo: outcome.isDemo },
      });
      return result;
    } catch (error) {
      const message = errorMessage(error);
      await db
        .from("business_research")
        .update({ status: "failed", error: message })
        .eq("id", researchRow.id);
      await db
        .from("business_profiles")
        .update({ status: "failed" })
        .eq("id", profileId);
      throw error;
    }
  });
}

async function handleIcpGeneration(
  job: JobEnvelope,
  context: JobContext,
): Promise<unknown> {
  return runTracked(job, context, async (_dbJobId, progress) => {
    const db = createAdminClient();
    const profileId = requiredString(job.payload, "businessProfileId");
    const { data: profile, error: profileError } = await db
      .from("business_profiles")
      .select(
        "id, name, description, products_services, target_regions, value_propositions",
      )
      .eq("id", profileId)
      .eq("org_id", job.orgId)
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (!profile) throw new Error("Business profile not found in organization");

    const { data: researchRows, error: researchError } = await db
      .from("business_research")
      .select("title, content_summary, extracted, source_url, status")
      .eq("org_id", job.orgId)
      .eq("business_profile_id", profileId)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(10);
    if (researchError) throw new Error(researchError.message);
    await progress(25, "synthesizing ICP");

    const ai = getProvider("ai");
    const draft = await generateIcpDraft({
      profile: profile as IcpProfileInput,
      research: (researchRows ?? []).map(
        (row) => toResearchOutcome(row as Record<string, unknown>),
      ),
      ai,
      isDemoAi: isDemoAi(ai),
    });
    await progress(70, "saving ICP");

    const { data: icp, error: icpError } = await db
      .from("icp_profiles")
      .insert({
        org_id: job.orgId,
        business_profile_id: profileId,
        name: draft.name,
        description: draft.description,
        criteria: draft.criteria,
        status: "draft",
        is_demo: draft.isDemo,
        demo_source: draft.isDemo ? draft.source : null,
        created_by:
          typeof job.payload.createdBy === "string" ? job.payload.createdBy : null,
      })
      .select("id")
      .single();
    if (icpError) throw new Error(icpError.message);

    if (draft.segments.length) {
      const { error: segmentError } = await db.from("customer_segments").insert(
        draft.segments.map((segment) => ({
          org_id: job.orgId,
          icp_profile_id: icp.id,
          name: segment.name,
          description: segment.description,
          criteria: segment.criteria,
        })),
      );
      if (segmentError) throw new Error(segmentError.message);
    }

    await recordUsage({
      orgId: job.orgId,
      provider: draft.provider,
      operation: "icp_generation",
      metadata: { businessProfileId: profileId, icpProfileId: icp.id, isDemo: draft.isDemo },
    });
    await audit({
      orgId: job.orgId,
      actorUserId:
        typeof job.payload.createdBy === "string" ? job.payload.createdBy : null,
      action: "icp.generated",
      entityType: "icp_profile",
      entityId: icp.id,
      metadata: { businessProfileId: profileId, isDemo: draft.isDemo },
    });

    return { icpProfileId: icp.id, segments: draft.segments.length, isDemo: draft.isDemo };
  });
}

async function findOrCreateCompany(
  db: Db,
  orgId: string,
  record: CompanyRecord,
): Promise<string> {
  const domain = record.domain.trim().toLowerCase();
  const fields = {
    name: record.name,
    website: record.website ?? null,
    industry: record.industry ?? null,
    country: record.country ?? null,
    city: record.city ?? null,
    employee_count: record.employeeCount ?? null,
    source: record.source,
    source_url: record.website ?? null,
    is_demo: record.isDemo,
    demo_source: record.isDemo ? record.source : null,
  };

  let query = db.from("companies").select("id").eq("org_id", orgId);
  if (domain) query = query.ilike("domain", domain);
  else query = query.ilike("name", record.name);
  const { data: existing, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  if (existing) {
    const { error: updateError } = await db
      .from("companies")
      .update(fields)
      .eq("id", existing.id);
    if (updateError) throw new Error(updateError.message);
    return existing.id as string;
  }

  const { data: created, error: insertError } = await db
    .from("companies")
    .insert({
      org_id: orgId,
      domain: domain || null,
      ...fields,
    })
    .select("id")
    .maybeSingle();
  if (insertError?.code === "23505") {
    const { data: conflict } = await db
      .from("companies")
      .select("id")
      .eq("org_id", orgId)
      .ilike("domain", domain)
      .maybeSingle();
    if (conflict) return conflict.id as string;
  }
  if (insertError) throw new Error(insertError.message);
  if (!created) throw new Error("Could not persist company");
  return created.id as string;
}

async function findOrCreateContact(
  db: Db,
  orgId: string,
  companyId: string,
  record: ContactRecord,
): Promise<string> {
  const fullName = `${record.firstName} ${record.lastName}`.trim() || record.email || "Unnamed contact";
  const fields = {
    company_id: companyId,
    first_name: record.firstName || null,
    last_name: record.lastName || null,
    full_name: fullName,
    job_title: record.jobTitle ?? null,
    seniority: record.seniority ?? null,
    professional_profile_url: record.linkedInUrl ?? null,
    email: record.email ?? null,
    source: record.source,
    source_url: record.linkedInUrl ?? null,
    is_demo: record.isDemo,
    demo_source: record.isDemo ? record.source : null,
  };

  let query = db.from("contacts").select("id").eq("org_id", orgId);
  if (record.linkedInUrl) query = query.eq("professional_profile_url", record.linkedInUrl);
  else if (record.email) query = query.ilike("email", record.email);
  else query = query.ilike("full_name", fullName);
  const { data: existing, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  if (existing) {
    const updateFields: Record<string, unknown> = { ...fields };
    if (!record.email) delete updateFields.email;
    const { error: updateError } = await db
      .from("contacts")
      .update(updateFields)
      .eq("id", existing.id);
    if (updateError) throw new Error(updateError.message);
    return existing.id as string;
  }

  const { data: created, error: insertError } = await db
    .from("contacts")
    .insert({ org_id: orgId, ...fields, email_verification_status: "unknown" })
    .select("id")
    .maybeSingle();
  if (insertError?.code === "23505") {
    let retry = db.from("contacts").select("id").eq("org_id", orgId);
    if (record.linkedInUrl) {
      retry = retry.eq("professional_profile_url", record.linkedInUrl);
    } else if (record.email) {
      retry = retry.ilike("email", record.email);
    } else {
      retry = retry.ilike("full_name", fullName);
    }
    const { data: conflict } = await retry.maybeSingle();
    if (conflict) return conflict.id as string;
  }
  if (insertError) throw new Error(insertError.message);
  if (!created) throw new Error("Could not persist contact");
  return created.id as string;
}

async function findOrCreateLead(input: {
  db: Db;
  orgId: string;
  companyId: string;
  contactId: string;
  company: CompanyRecord;
  contact: ContactRecord;
  fitScore: number;
  filters: DiscoveryFilters;
  isDemo: boolean;
  createdBy: string | null;
}): Promise<string> {
  const { db, orgId, company, contact, filters } = input;
  const fullName =
    `${contact.firstName} ${contact.lastName}`.trim() || contact.email || "Unnamed contact";
  const email =
    contact.email && (contact.isDemo || !isSyntheticEmail(contact.email))
      ? contact.email.trim().toLowerCase()
      : null;
  const domain = company.domain.trim().toLowerCase();
  const fields = {
    contact_id: input.contactId,
    company_id: input.companyId,
    first_name: contact.firstName || null,
    last_name: contact.lastName || null,
    full_name: fullName,
    job_title: contact.jobTitle ?? null,
    company_name: company.name,
    company_website: company.website ?? null,
    company_domain: domain || null,
    industry: company.industry ?? null,
    country: company.country ?? null,
    city: company.city ?? null,
    professional_profile_url: contact.linkedInUrl ?? null,
    business_email: email,
    lead_source: contact.source,
    source_url: contact.linkedInUrl ?? company.website ?? null,
    fit_score: input.fitScore,
    research_summary: {
      mode: input.isDemo ? "demo-synthetic" : "provider-data",
      score_basis: "heuristic match against discovery filters",
      filters: {
        industries: filters.industries ?? [],
        countries: filters.countries ?? [],
        jobTitles: filters.jobTitles ?? [],
      },
      provider: contact.source,
    },
    is_demo: input.isDemo,
    demo_source: input.isDemo ? contact.source : null,
  };

  let query = db.from("leads").select("id").eq("org_id", orgId);
  if (email) query = query.ilike("business_email", email);
  else if (contact.linkedInUrl)
    query = query.eq("professional_profile_url", contact.linkedInUrl);
  else query = query.ilike("full_name", fullName).ilike("company_domain", domain);
  const { data: existing, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  if (existing) {
    const updateFields: Record<string, unknown> = {
      ...fields,
      updated_at: new Date().toISOString(),
    };
    if (!email) delete updateFields.business_email;
    const { error: updateError } = await db
      .from("leads")
      .update(updateFields)
      .eq("id", existing.id);
    if (updateError) throw new Error(updateError.message);
    return existing.id as string;
  }

  const { data: created, error: insertError } = await db
    .from("leads")
    .insert({ org_id: orgId, ...fields, email_verification_status: "unknown" })
    .select("id")
    .maybeSingle();
  if (insertError?.code === "23505") {
    let retry = db.from("leads").select("id").eq("org_id", orgId);
    if (email) {
      retry = retry.ilike("business_email", email);
    } else if (contact.linkedInUrl) {
      retry = retry.eq("professional_profile_url", contact.linkedInUrl);
    } else {
      retry = retry.ilike("full_name", fullName).ilike("company_domain", domain);
    }
    const { data: conflict } = await retry.maybeSingle();
    if (conflict) return conflict.id as string;
  }
  if (insertError) throw new Error(insertError.message);
  if (!created) throw new Error("Could not persist lead");
  void input.createdBy;
  return created.id as string;
}

async function handleLeadDiscovery(
  job: JobEnvelope,
  context: JobContext,
): Promise<unknown> {
  return runTracked(job, context, async (_dbJobId, progress) => {
    const db = createAdminClient();
    const filters: DiscoveryFilters = {
      keywords: asStringArray(job.payload.keywords),
      industries: asStringArray(job.payload.industries),
      countries: asStringArray(job.payload.countries),
      city: typeof job.payload.city === "string" ? job.payload.city : null,
      employeeMin:
        typeof job.payload.employeeMin === "number" ? job.payload.employeeMin : null,
      employeeMax:
        typeof job.payload.employeeMax === "number" ? job.payload.employeeMax : null,
      jobTitles: asStringArray(job.payload.jobTitles),
      seniority: typeof job.payload.seniority === "string" ? job.payload.seniority : null,
      limit: typeof job.payload.limit === "number" ? job.payload.limit : 25,
    };

    let icpCriteria: unknown = null;
    if (typeof job.payload.icpProfileId === "string") {
      const { data: icp } = await db
        .from("icp_profiles")
        .select("criteria")
        .eq("id", job.payload.icpProfileId)
        .eq("org_id", job.orgId)
        .maybeSingle();
      icpCriteria = icp?.criteria ?? null;
    }
    let profileRegions: unknown = null;
    if (typeof job.payload.businessProfileId === "string") {
      const { data: profile } = await db
        .from("business_profiles")
        .select("target_regions")
        .eq("id", job.payload.businessProfileId)
        .eq("org_id", job.orgId)
        .maybeSingle();
      profileRegions = profile?.target_regions ?? null;
    }

    const searchInput = buildCompanySearchInput({
      orgId: job.orgId,
      filters,
      icpCriteria,
      profileRegions,
    });
    await progress(20, "searching companies");

    const provider = getProvider("prospectData");
    const companiesPage = await provider.searchCompanies(searchInput);
    if (!companiesPage.items.length) {
      return { companies: 0, contacts: 0, leads: 0, leadListId: null, isDemo: companiesPage.isDemo };
    }

    const companyIds: string[] = [];
    const companyByProviderId = new Map<string, CompanyRecord>();
    for (const company of companiesPage.items) {
      const companyId = await findOrCreateCompany(db, job.orgId, company);
      companyIds.push(companyId);
      companyByProviderId.set(company.id, company);
    }
    await progress(45, "matching decision makers");

    const contactsPage = await provider.searchDecisionMakers({
      ...searchInput,
      // Provider adapters expect their own company ids, not our database ids.
      companyIds: companiesPage.items.map((company) => company.id),
    });
    const leadIds: string[] = [];
    for (const contact of contactsPage.items) {
      const providerCompanyId = contact.companyId ?? "";
      const company = companyByProviderId.get(providerCompanyId) ?? null;
      const companyId =
        companyIds[companiesPage.items.findIndex((item) => item.id === providerCompanyId)] ?? null;
      if (!company) continue;
      const contactId = await findOrCreateContact(
        db,
        job.orgId,
        companyId ?? "",
        contact,
      );
      const isDemo = contact.isDemo || companiesPage.isDemo;
      const leadId = await findOrCreateLead({
        db,
        orgId: job.orgId,
        companyId: companyId ?? "",
        contactId,
        company,
        contact,
        fitScore: scoreLead({ contact, company, filters: searchInput }),
        filters,
        isDemo,
        createdBy:
          typeof job.payload.createdBy === "string" ? job.payload.createdBy : null,
      });
      leadIds.push(leadId);
    }
    await progress(80, "organizing leads");

    let leadListId: string | null = null;
    const listName =
      typeof job.payload.listName === "string" ? job.payload.listName.trim() : "";
    if (listName && leadIds.length) {
      const { data: existingList } = await db
        .from("lead_lists")
        .select("id")
        .eq("org_id", job.orgId)
        .eq("name", listName)
        .maybeSingle();
      if (existingList) {
        leadListId = existingList.id as string;
      } else {
        const { data: newList, error: listError } = await db
          .from("lead_lists")
          .insert({
            org_id: job.orgId,
            name: listName,
            created_by:
              typeof job.payload.createdBy === "string" ? job.payload.createdBy : null,
          })
          .select("id")
          .single();
        if (listError) throw new Error(listError.message);
        leadListId = newList.id as string;
      }

      const { error: itemsError } = await db.from("lead_list_items").upsert(
        leadIds.map((leadId) => ({
          org_id: job.orgId,
          lead_list_id: leadListId,
          lead_id: leadId,
          added_by:
            typeof job.payload.createdBy === "string" ? job.payload.createdBy : null,
        })),
        { onConflict: "lead_list_id,lead_id", ignoreDuplicates: true },
      );
      if (itemsError) throw new Error(itemsError.message);
    }

    await recordUsage({
      orgId: job.orgId,
      provider: companiesPage.provider,
      operation: "lead_discovery",
      units: companiesPage.items.length + contactsPage.items.length,
      metadata: {
        companies: companiesPage.items.length,
        contacts: contactsPage.items.length,
        leads: leadIds.length,
        isDemo: companiesPage.isDemo,
      },
    });
    await audit({
      orgId: job.orgId,
      actorUserId:
        typeof job.payload.createdBy === "string" ? job.payload.createdBy : null,
      action: "leads.discovered",
      entityType: "lead_list",
      entityId: leadListId,
      metadata: { companies: companyIds.length, leads: leadIds.length, isDemo: companiesPage.isDemo },
    });

    return {
      companies: companyIds.length,
      contacts: contactsPage.items.length,
      leads: leadIds.length,
      leadListId,
      leadIds,
      isDemo: companiesPage.isDemo,
    };
  });
}

async function handleContactEnrichment(
  job: JobEnvelope,
  context: JobContext,
): Promise<unknown> {
  return runTracked(job, context, async (_dbJobId, progress) => {
    const db = createAdminClient();
    const leadId = requiredString(job.payload, "leadId");
    const { data: lead, error: leadError } = await db
      .from("leads")
      .select(
        "id, contact_id, first_name, last_name, full_name, job_title, company_name, company_domain, business_email, email_verification_status, lead_source, is_demo",
      )
      .eq("id", leadId)
      .eq("org_id", job.orgId)
      .maybeSingle();
    if (leadError) throw new Error(leadError.message);
    if (!lead) throw new Error("Lead not found in organization");

    const { data: contact } = lead.contact_id
      ? await db
          .from("contacts")
          .select("id, first_name, last_name, job_title, seniority, email, professional_profile_url, is_demo")
          .eq("id", lead.contact_id)
          .eq("org_id", job.orgId)
          .maybeSingle()
      : { data: null };

    const contactRecord: ContactRecord = {
      id: contact?.id ?? lead.id,
      firstName: contact?.first_name ?? lead.first_name ?? "",
      lastName: contact?.last_name ?? lead.last_name ?? "",
      jobTitle: contact?.job_title ?? lead.job_title ?? undefined,
      seniority: contact?.seniority ?? undefined,
      companyName: lead.company_name ?? undefined,
      companyDomain: lead.company_domain ?? undefined,
      email: contact?.email ?? lead.business_email ?? null,
      linkedInUrl: contact?.professional_profile_url ?? undefined,
      source: lead.lead_source,
      isDemo: Boolean(lead.is_demo || contact?.is_demo),
    };
    await progress(25, "enriching contact");

    const provider = getProvider("enrichment");
    const result = await provider.findEmail({ orgId: job.orgId, contact: contactRecord });
    let email = result.email?.trim().toLowerCase() ?? null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) email = null;
    if (email && isSyntheticEmail(email) && !result.isDemo) {
      throw new Error("Live enrichment returned a reserved demo email address");
    }

    let applied = false;
    if (email && !lead.business_email) {
      const leadUpdate = await db
        .from("leads")
        .update({ business_email: email, email_verification_status: "unknown" })
        .eq("id", leadId);
      if (leadUpdate.error) throw new Error(leadUpdate.error.message);
      if (contact?.id && !contact.email) {
        await db.from("contacts").update({ email }).eq("id", contact.id);
      }
      applied = true;
    }
    await progress(70, "saving enrichment");

    const { error: jobError } = await db.from("enrichment_jobs").insert({
      org_id: job.orgId,
      lead_id: leadId,
      provider: result.source,
      status: "completed",
      requested_fields: ["email"],
      result: {
        email,
        source: result.source,
        isDemo: result.isDemo,
        applied,
      },
      cost_amount: result.costUnits,
    });
    if (jobError) throw new Error(jobError.message);

    await recordUsage({
      orgId: job.orgId,
      provider: result.source,
      operation: "contact_enrichment",
      units: result.costUnits || 1,
      metadata: { leadId, found: Boolean(email), isDemo: result.isDemo },
    });

    return { leadId, email, applied, isDemo: result.isDemo };
  });
}

async function handleEmailVerification(
  job: JobEnvelope,
  context: JobContext,
): Promise<unknown> {
  return runTracked(job, context, async (_dbJobId, progress) => {
    const db = createAdminClient();
    const leadId = requiredString(job.payload, "leadId");
    const { data: lead, error: leadError } = await db
      .from("leads")
      .select(
        "id, contact_id, business_email, is_demo, email_verification_status",
      )
      .eq("id", leadId)
      .eq("org_id", job.orgId)
      .maybeSingle();
    if (leadError) throw new Error(leadError.message);
    if (!lead) throw new Error("Lead not found in organization");
    if (!lead.business_email) {
      throw new Error("Lead has no email address to verify");
    }
    await progress(30, "verifying email");

    const provider = getProvider("emailVerification");
    const result = await provider.verify({ email: lead.business_email });
    await progress(70, "saving verification");

    const { error: verificationError } = await db
      .from("email_verifications")
      .insert({
        org_id: job.orgId,
        lead_id: leadId,
        email: lead.business_email,
        status: result.status,
        provider: result.source,
        source: result.source,
        is_demo: result.isDemo,
        cost_amount: result.costUnits,
      });
    if (verificationError) throw new Error(verificationError.message);

    await db
      .from("leads")
      .update({ email_verification_status: result.status })
      .eq("id", leadId);
    if (lead.contact_id) {
      await db
        .from("contacts")
        .update({ email_verification_status: result.status })
        .eq("id", lead.contact_id);
    }

    await recordUsage({
      orgId: job.orgId,
      provider: result.source,
      operation: "email_verification",
      units: result.costUnits || 1,
      metadata: { leadId, status: result.status, isDemo: result.isDemo },
    });

    return {
      leadId,
      status: result.status,
      isDemo: result.isDemo,
      provider: result.source,
    };
  });
}

export function registerPhase2Handlers(queue: JobQueue): void {
  queue.registerHandler("website_research", handleWebsiteResearch);
  queue.registerHandler("icp_generation", handleIcpGeneration);
  queue.registerHandler("lead_discovery", handleLeadDiscovery);
  queue.registerHandler("contact_enrichment", handleContactEnrichment);
  queue.registerHandler("email_verification", handleEmailVerification);
}
