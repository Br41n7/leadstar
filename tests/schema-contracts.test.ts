import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const schema = readFileSync(join(root, "supabase", "schema.sql"), "utf8");
const migrations = [
  "0001_core.sql",
  "0002_business_icp_leads.sql",
  "0003_outreach.sql",
  "0004_meetings_billing.sql",
  "0005_phase2.sql",
  "0006_phase3.sql",
  "0007_phase4.sql",
]
  .map((file) => readFileSync(join(root, "supabase", "migrations", file), "utf8"))
  .join("\n");
const seed = readFileSync(join(root, "scripts", "seed-demo.sql"), "utf8");

const requiredTables = [
  "profiles",
  "organizations",
  "organization_members",
  "organization_invitations",
  "business_profiles",
  "business_research",
  "icp_profiles",
  "customer_segments",
  "companies",
  "contacts",
  "leads",
  "lead_lists",
  "lead_list_items",
  "enrichment_jobs",
  "email_verifications",
  "email_templates",
  "email_drafts",
  "campaigns",
  "campaign_sequences",
  "campaign_leads",
  "campaign_emails",
  "email_events",
  "conversations",
  "conversation_messages",
  "reply_drafts",
  "lead_notes",
  "lead_status_history",
  "meetings",
  "calendar_connections",
  "wallets",
  "credit_transactions",
  "payment_transactions",
  "subscriptions",
  "integrations",
  "provider_usage",
  "background_jobs",
  "suppression_lists",
  "unsubscribe_records",
  "notifications",
  "audit_logs",
  "system_settings",
  "platform_admins",
];

const tenantTables = requiredTables.filter(
  (table) =>
    !["profiles", "organizations", "platform_admins", "system_settings"].includes(table),
);

function tableBlock(table: string): string {
  const start = schema.indexOf(`create table if not exists public.${table}`);
  expect(start, `${table} should exist`).toBeGreaterThanOrEqual(0);
  const end = schema.indexOf("\n);", start);
  return schema.slice(start, end);
}

describe("database schema contracts", () => {
  it("defines every required table", () => {
    for (const table of requiredTables) {
      expect(schema).toContain(`create table if not exists public.${table}`);
    }
  });

  it("isolates tenant tables by org_id", () => {
    for (const table of tenantTables) {
      expect(tableBlock(table), `${table} should have org_id`).toMatch(/\borg_id uuid/);
    }
  });

  it("enables row level security on every table", () => {
    for (const table of requiredTables) {
      expect(schema).toContain(`alter table public.${table} enable row level security`);
    }
  });

  it("creates policies for tenant data", () => {
    for (const table of ["leads", "campaigns", "conversations", "wallets", "background_jobs"]) {
      expect(schema).toContain(`policy ${table}`);
    }
  });

  it("labels synthetic companies and leads", () => {
    for (const table of ["companies", "leads"]) {
      const block = tableBlock(table);
      expect(block).toContain("is_demo boolean not null default false");
      expect(block).toContain("demo_source text");
    }
  });

  it("enforces dedupe indexes for lead discovery", () => {
    expect(schema).toContain("leads_org_email_unique_idx");
    expect(schema).toContain("leads_org_profile_unique_idx");
    expect(schema).toContain("companies_org_domain_unique_idx");
    expect(schema).toContain("background_jobs_idempotency_unique_idx");
  });

  it("keeps money and audit ledgers append-only", () => {
    for (const table of ["credit_transactions", "payment_transactions", "audit_logs"]) {
      expect(schema).toContain(`${table}_append_only`);
    }
    expect(schema).not.toContain("create policy credit_transactions_update");
    expect(schema).not.toContain("create policy payment_transactions_update");
    expect(schema).not.toContain("create policy audit_logs_update");
  });

  it("creates an organization, owner membership and wallet for new auth users", () => {
    expect(schema).toContain("create or replace function public.handle_new_user()");
    expect(schema).toContain("insert into public.organizations");
    expect(schema).toContain("values (v_org_id, new.id, 'owner', 'active')");
    expect(schema).toContain("create trigger organizations_create_wallet");
    expect(schema).toContain("insert into public.wallets (org_id)");
  });

  it("prevents admins from changing or removing owner memberships", () => {
    expect(schema).toContain(
      "(public.has_org_role(org_id, array['admin']) and role <> 'owner')",
    );
    expect(schema).toContain("create or replace function public.shares_org_with");
    expect(schema).not.toContain("create policy organizations_insert");
  });

  it("lets workspace managers create tracked jobs but not arbitrary tables", () => {
    expect(schema).toContain("create policy background_jobs_insert");
    expect(schema).toContain(
      "public.has_org_role(org_id, array['owner', 'admin', 'manager'])",
    );
    expect(schema).not.toContain("create policy background_jobs_update");
  });

  it("gates campaigns on explicit approval and delivery bookkeeping", () => {
    expect(schema).toContain("'draft', 'discovery', 'review', 'approved', 'scheduled'");
    expect(schema).toContain("'queued', 'scheduled', 'sending', 'sent', 'delivered'");
    expect(schema).toContain("requires_verified_email boolean not null default true");
    expect(schema).toContain("review_notes text");
    expect(schema).toContain("campaign_emails_due_idx");
  });

  it("protects email drafts and suppression writes with manager-only policies", () => {
    for (const policy of [
      "email_drafts_select",
      "email_drafts_insert",
      "email_drafts_update",
      "email_drafts_delete",
    ]) {
      expect(schema).toContain(`create policy ${policy} on public.email_drafts`);
    }
    expect(schema).toContain("create policy suppression_lists_insert");
    expect(schema).toContain("create policy suppression_lists_delete");
    expect(schema).toContain(
      "public.has_org_role(org_id, array['owner', 'admin', 'manager'])",
    );
  });

  it("gates replies on human approval and records classification provenance", () => {
    expect(schema).toContain("create table if not exists public.reply_drafts");
    expect(schema).toContain("classification_confidence numeric(4, 3)");
    expect(schema).toContain("classification_source text");
    expect(schema).toContain("classified_at timestamptz");
    expect(schema).toContain("conversation_messages_provider_id_unique_idx");
    expect(schema).toContain("reply_drafts_approval_check");
    expect(schema).toContain("status not in ('approved', 'sending')");
    expect(schema).toContain("create policy reply_drafts_select");
    expect(schema).toContain("create policy reply_drafts_write");
    expect(schema).toContain("create policy conversation_messages_update");
  });

  it("adds meeting provider metadata without weakening existing meeting RLS", () => {
    expect(schema).toContain("alter table public.meetings");
    expect(schema).toContain("add column if not exists provider text");
    expect(schema).toContain("add column if not exists is_demo boolean not null default false");
    expect(schema).toContain("confirmed_at timestamptz");
    expect(schema).toContain("cancelled_at timestamptz");
    expect(schema).toContain("meetings_org_status_idx");
    expect(schema).toContain("create policy meetings_write");
  });

  it("seeds only clearly labeled synthetic demo data", () => {
    expect(seed).toContain("SYNTHETIC DEMO DATA ONLY");
    expect(seed).toContain("is_demo");
    expect(seed).toContain(".example");
    expect(seed).toContain("demo_source");
  });

  it("keeps the migrations and combined schema in sync on table coverage", () => {
    for (const table of requiredTables) {
      expect(migrations).toContain(`create table if not exists public.${table}`);
    }
  });
});
