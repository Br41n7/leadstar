-- 0002_business_icp_leads.sql
-- Business profiles, research, ideal customer profiles and lead discovery.

create table if not exists public.business_profiles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  website text,
  description text,
  products_services jsonb not null default '[]'::jsonb,
  ideal_customer jsonb not null default '{}'::jsonb,
  target_regions text[] not null default '{}'::text[],
  value_propositions jsonb not null default '[]'::jsonb,
  competitors jsonb not null default '[]'::jsonb,
  business_model text,
  status text not null default 'pending',
  is_demo boolean not null default false,
  demo_source text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_profiles_status_check
    check (status in ('pending', 'analyzing', 'completed', 'failed')),
  constraint business_profiles_name_check check (length(btrim(name)) >= 2)
);
create index if not exists business_profiles_org_created_idx
  on public.business_profiles (org_id, created_at desc);

create table if not exists public.business_research (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  business_profile_id uuid not null references public.business_profiles (id) on delete cascade,
  source_url text,
  title text,
  content_summary text,
  extracted jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_research_status_check
    check (status in ('pending', 'analyzing', 'completed', 'failed'))
);
create index if not exists business_research_profile_idx
  on public.business_research (business_profile_id, created_at desc);

create table if not exists public.icp_profiles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  business_profile_id uuid references public.business_profiles (id) on delete set null,
  name text not null,
  description text,
  criteria jsonb not null default '{}'::jsonb,
  status text not null default 'draft',
  is_demo boolean not null default false,
  demo_source text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint icp_profiles_status_check
    check (status in ('draft', 'active', 'archived')),
  constraint icp_profiles_name_check check (length(btrim(name)) >= 2)
);
create index if not exists icp_profiles_org_created_idx
  on public.icp_profiles (org_id, created_at desc);
create index if not exists icp_profiles_criteria_gin_idx
  on public.icp_profiles using gin (criteria);

create table if not exists public.customer_segments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  icp_profile_id uuid not null references public.icp_profiles (id) on delete cascade,
  name text not null,
  description text,
  criteria jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_segments_name_check check (length(btrim(name)) >= 2)
);
create index if not exists customer_segments_icp_idx
  on public.customer_segments (icp_profile_id, created_at desc);

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  domain text,
  website text,
  industry text,
  country text,
  state text,
  city text,
  employee_count integer check (employee_count is null or employee_count >= 0),
  estimated_revenue numeric(14, 2) check (estimated_revenue is null or estimated_revenue >= 0),
  technologies text[] not null default '{}'::text[],
  business_category text,
  source text not null default 'unknown',
  source_url text,
  is_demo boolean not null default false,
  demo_source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint companies_name_check check (length(btrim(name)) >= 2)
);
create index if not exists companies_org_created_idx
  on public.companies (org_id, created_at desc);
create index if not exists companies_org_industry_idx
  on public.companies (org_id, industry);
create index if not exists companies_org_country_idx
  on public.companies (org_id, country);
create unique index if not exists companies_org_domain_unique_idx
  on public.companies (org_id, lower(domain))
  where domain is not null;

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  company_id uuid references public.companies (id) on delete set null,
  first_name text,
  last_name text,
  full_name text not null,
  job_title text,
  seniority text,
  professional_profile_url text,
  email text,
  email_verification_status text not null default 'unknown',
  source text not null default 'unknown',
  source_url text,
  is_demo boolean not null default false,
  demo_source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contacts_verification_check
    check (email_verification_status in ('verified', 'risky', 'invalid', 'unknown')),
  constraint contacts_full_name_check check (length(btrim(full_name)) >= 2)
);
create index if not exists contacts_org_company_idx
  on public.contacts (org_id, company_id);
create unique index if not exists contacts_org_profile_unique_idx
  on public.contacts (org_id, professional_profile_url)
  where professional_profile_url is not null;
create unique index if not exists contacts_org_email_unique_idx
  on public.contacts (org_id, lower(email))
  where email is not null;

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  company_id uuid references public.companies (id) on delete set null,
  first_name text,
  last_name text,
  full_name text not null,
  job_title text,
  company_name text,
  company_website text,
  company_domain text,
  industry text,
  country text,
  city text,
  professional_profile_url text,
  business_email text,
  email_verification_status text not null default 'unknown',
  lead_source text not null default 'unknown',
  source_url text,
  fit_score integer not null default 0,
  status text not null default 'new',
  research_summary jsonb not null default '{}'::jsonb,
  is_demo boolean not null default false,
  demo_source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leads_verification_check
    check (email_verification_status in ('verified', 'risky', 'invalid', 'unknown')),
  constraint leads_fit_score_check check (fit_score between 0 and 100),
  constraint leads_status_check
    check (status in (
      'new', 'qualified', 'contacted', 'replied', 'interested',
      'meeting_booked', 'not_interested', 'unsubscribed'
    )),
  constraint leads_full_name_check check (length(btrim(full_name)) >= 2)
);
create index if not exists leads_org_created_idx
  on public.leads (org_id, created_at desc);
create index if not exists leads_org_status_idx
  on public.leads (org_id, status);
create index if not exists leads_org_fit_idx
  on public.leads (org_id, fit_score desc);
create index if not exists leads_org_company_idx
  on public.leads (org_id, company_id);
create unique index if not exists leads_org_email_unique_idx
  on public.leads (org_id, lower(business_email))
  where business_email is not null;
create unique index if not exists leads_org_profile_unique_idx
  on public.leads (org_id, professional_profile_url)
  where professional_profile_url is not null;
create unique index if not exists leads_org_name_company_unique_idx
  on public.leads (org_id, lower(full_name), lower(coalesce(company_domain, '')))
  where company_domain is not null;

create table if not exists public.lead_lists (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  description text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lead_lists_name_check check (length(btrim(name)) >= 2)
);
create index if not exists lead_lists_org_created_idx
  on public.lead_lists (org_id, created_at desc);

create table if not exists public.lead_list_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  lead_list_id uuid not null references public.lead_lists (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (lead_list_id, lead_id)
);
create index if not exists lead_list_items_org_idx
  on public.lead_list_items (org_id, lead_list_id);

create table if not exists public.enrichment_jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  lead_id uuid references public.leads (id) on delete set null,
  provider text not null,
  status text not null default 'pending',
  requested_fields text[] not null default '{}'::text[],
  result jsonb not null default '{}'::jsonb,
  cost_amount numeric(12, 4) not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enrichment_jobs_status_check
    check (status in ('pending', 'waiting', 'active', 'completed', 'failed', 'cancelled'))
);
create index if not exists enrichment_jobs_org_status_idx
  on public.enrichment_jobs (org_id, status, created_at desc);

create table if not exists public.email_verifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  lead_id uuid references public.leads (id) on delete set null,
  email text not null,
  status text not null default 'unknown',
  provider text not null,
  source text,
  is_demo boolean not null default false,
  cost_amount numeric(12, 4) not null default 0,
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint email_verifications_status_check
    check (status in ('verified', 'risky', 'invalid', 'unknown'))
);
create index if not exists email_verifications_org_email_idx
  on public.email_verifications (org_id, lower(email), checked_at desc);

-- Updated-at triggers
do $$
declare
  t text;
begin
  foreach t in array array[
    'business_profiles', 'business_research', 'icp_profiles', 'customer_segments',
    'companies', 'contacts', 'leads', 'lead_lists', 'enrichment_jobs'
  ] loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I', t, t);
    execute format(
      'create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t, t
    );
  end loop;
end $$;

-- Row level security
alter table public.business_profiles enable row level security;
alter table public.business_research enable row level security;
alter table public.icp_profiles enable row level security;
alter table public.customer_segments enable row level security;
alter table public.companies enable row level security;
alter table public.contacts enable row level security;
alter table public.leads enable row level security;
alter table public.lead_lists enable row level security;
alter table public.lead_list_items enable row level security;
alter table public.enrichment_jobs enable row level security;
alter table public.email_verifications enable row level security;

create policy business_profiles_select on public.business_profiles
  for select to authenticated using (public.can_access_org(org_id));
create policy business_profiles_insert on public.business_profiles
  for insert to authenticated with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy business_profiles_update on public.business_profiles
  for update to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy business_profiles_delete on public.business_profiles
  for delete to authenticated using (public.has_org_role(org_id, array['owner', 'admin']));

create policy business_research_select on public.business_research
  for select to authenticated using (public.can_access_org(org_id));
create policy business_research_write on public.business_research
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

create policy icp_profiles_select on public.icp_profiles
  for select to authenticated using (public.can_access_org(org_id));
create policy icp_profiles_insert on public.icp_profiles
  for insert to authenticated with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy icp_profiles_update on public.icp_profiles
  for update to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy icp_profiles_delete on public.icp_profiles
  for delete to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

create policy customer_segments_select on public.customer_segments
  for select to authenticated using (public.can_access_org(org_id));
create policy customer_segments_write on public.customer_segments
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

create policy companies_select on public.companies
  for select to authenticated using (public.can_access_org(org_id));
create policy companies_insert on public.companies
  for insert to authenticated with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy companies_update on public.companies
  for update to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy companies_delete on public.companies
  for delete to authenticated using (public.has_org_role(org_id, array['owner', 'admin']));

create policy contacts_select on public.contacts
  for select to authenticated using (public.can_access_org(org_id));
create policy contacts_write on public.contacts
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

create policy leads_select on public.leads
  for select to authenticated using (public.can_access_org(org_id));
create policy leads_insert on public.leads
  for insert to authenticated with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy leads_update on public.leads
  for update to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy leads_delete on public.leads
  for delete to authenticated using (public.has_org_role(org_id, array['owner', 'admin']));

create policy lead_lists_select on public.lead_lists
  for select to authenticated using (public.can_access_org(org_id));
create policy lead_lists_write on public.lead_lists
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

create policy lead_list_items_select on public.lead_list_items
  for select to authenticated using (public.can_access_org(org_id));
create policy lead_list_items_write on public.lead_list_items
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

create policy enrichment_jobs_select on public.enrichment_jobs
  for select to authenticated using (public.can_access_org(org_id));
create policy enrichment_jobs_insert on public.enrichment_jobs
  for insert to authenticated with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

create policy email_verifications_select on public.email_verifications
  for select to authenticated using (public.can_access_org(org_id));
