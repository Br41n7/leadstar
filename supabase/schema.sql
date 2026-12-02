-- Leadstar complete schema (fresh Supabase project)
-- Generated from supabase/migrations/*.sql in order.
-- For existing databases, run the numbered migrations instead.
-- 0001_core.sql
-- Leadstar core tenancy, people, admin and configuration schema.
-- Uses Supabase Auth. auth.uid() is a UUID. No Clerk usage.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_email_lowercase check (email is null or email = lower(email))
);

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_by uuid references auth.users (id) on delete set null,
  settings jsonb not null default '{}'::jsonb,
  is_demo boolean not null default false,
  demo_source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organizations_name_check check (length(btrim(name)) >= 2),
  constraint organizations_slug_check check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organization_members_role_check check (role in ('owner', 'admin', 'manager', 'member')),
  constraint organization_members_status_check check (status in ('active', 'invited', 'removed')),
  constraint organization_members_org_user_unique unique (org_id, user_id)
);

create table if not exists public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  email text not null,
  role text not null default 'member',
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organization_invitations_email_lowercase check (email = lower(email)),
  constraint organization_invitations_role_check check (role in ('owner', 'admin', 'manager', 'member'))
);

create table if not exists public.platform_admins (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint platform_admins_email_lowercase check (email = lower(email))
);

create table if not exists public.system_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations (id) on delete set null,
  actor_user_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index if not exists organization_members_user_id_idx
  on public.organization_members (user_id);
create index if not exists organization_members_org_status_idx
  on public.organization_members (org_id, status);
create index if not exists organization_members_org_role_idx
  on public.organization_members (org_id, role);
create index if not exists organization_invitations_org_email_idx
  on public.organization_invitations (org_id, email);
create index if not exists organization_invitations_pending_idx
  on public.organization_invitations (org_id, expires_at)
  where accepted_at is null;
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, read_at)
  where read_at is null;
create index if not exists notifications_org_created_idx
  on public.notifications (org_id, created_at desc);
create index if not exists audit_logs_org_created_idx
  on public.audit_logs (org_id, created_at desc);
create index if not exists audit_logs_actor_idx
  on public.audit_logs (actor_user_id, created_at desc);
create index if not exists audit_logs_entity_idx
  on public.audit_logs (org_id, entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

create or replace function public.current_org_ids()
returns uuid[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(m.org_id order by m.org_id), '{}'::uuid[])
  from public.organization_members m
  where m.user_id = auth.uid()
    and m.status = 'active';
$$;

create or replace function public.has_org_role(org uuid, roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.org_id = org
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.role = any (roles)
  );
$$;

create or replace function public.can_access_org(org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.org_id = org
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

-- Lets teammates see each other's display name and email in workspace settings
-- without exposing profiles from other organizations.
create or replace function public.shares_org_with(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members me
    join public.organization_members them on them.org_id = me.org_id
    where me.user_id = auth.uid()
      and me.status = 'active'
      and them.user_id = target_user
      and them.status = 'active'
  );
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.email = lower(coalesce(auth.email(), auth.jwt() ->> 'email'))
  );
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.reject_append_only_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Table % is append-only', tg_table_name using errcode = '55000';
end;
$$;

-- Keep public.profiles in sync with Supabase Auth users.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_org_name text;
  v_slug text;
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(public.profiles.full_name, excluded.full_name),
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
        updated_at = now();

  -- Registration collects an organization name. Create a workspace and owner
  -- membership atomically so the user can enter the dashboard immediately.
  v_org_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'organization_name', '')), '');
  if v_org_name is null then
    v_org_name := 'My workspace';
  end if;

  v_slug := trim(both '-' from regexp_replace(lower(v_org_name), '[^a-z0-9]+', '-', 'g'));
  if v_slug is null or length(v_slug) = 0 then
    v_slug := 'workspace';
  end if;
  if exists (select 1 from public.organizations o where o.slug = v_slug) then
    v_slug := v_slug || '-' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;

  insert into public.organizations (name, slug, created_by)
  values (v_org_name, v_slug, new.id)
  returning id into v_org_id;

  insert into public.organization_members (org_id, user_id, role, status)
  values (v_org_id, new.id, 'owner', 'active');

  return new;
end;
$$;

-- Atomically create an organization and its first owner membership.
create or replace function public.create_organization(p_name text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_org_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_name is null or length(btrim(p_name)) < 2 then
    raise exception 'Organization name must be at least 2 characters' using errcode = '22023';
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Invalid organization slug' using errcode = '22023';
  end if;

  insert into public.organizations (name, slug, created_by)
  values (btrim(p_name), p_slug, v_user_id)
  returning id into v_org_id;

  insert into public.organization_members (org_id, user_id, role, status)
  values (v_org_id, v_user_id, 'owner', 'active');

  return v_org_id;
end;
$$;

-- Invite acceptance is intentionally a SECURITY DEFINER RPC so token hashes are
-- never exposed through a public SELECT policy.
create or replace function public.accept_organization_invitation(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := lower(coalesce(auth.email(), auth.jwt() ->> 'email'));
  v_invitation public.organization_invitations%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if v_email is null then
    raise exception 'Authenticated user has no email address' using errcode = '22023';
  end if;

  select *
    into v_invitation
    from public.organization_invitations
   where token_hash = p_token_hash
     and accepted_at is null
     and expires_at > now()
   for update;

  if not found then
    raise exception 'Invitation not found or expired' using errcode = 'P0002';
  end if;

  if lower(v_invitation.email) <> v_email then
    raise exception 'Invitation email does not match authenticated user' using errcode = '42501';
  end if;

  insert into public.organization_members (org_id, user_id, role, status)
  values (v_invitation.org_id, v_user_id, v_invitation.role, 'active')
  on conflict (org_id, user_id) do update
    set status = 'active',
        updated_at = now();

  update public.organization_invitations
     set accepted_at = now(),
         updated_at = now()
   where id = v_invitation.id;

  return v_invitation.org_id;
end;
$$;

create or replace function public.create_notification(
  p_org_id uuid,
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.role() <> 'service_role' then
    if auth.uid() is null or not public.can_access_org(p_org_id) then
      raise exception 'Not allowed to create notifications for this organization' using errcode = '42501';
    end if;
  end if;

  if not exists (
    select 1
      from public.organization_members m
     where m.org_id = p_org_id
       and m.user_id = p_user_id
       and m.status <> 'removed'
  ) then
    raise exception 'Target user is not a member of this organization' using errcode = '22023';
  end if;

  insert into public.notifications (org_id, user_id, type, title, body, metadata)
  values (p_org_id, p_user_id, p_type, p_title, p_body, coalesce(p_metadata, '{}'::jsonb))
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.current_org_ids() from public;
revoke all on function public.has_org_role(uuid, text[]) from public;
revoke all on function public.can_access_org(uuid) from public;
revoke all on function public.shares_org_with(uuid) from public;
revoke all on function public.is_platform_admin() from public;
revoke all on function public.create_organization(text, text) from public;
revoke all on function public.accept_organization_invitation(text) from public;
revoke all on function public.create_notification(uuid, uuid, text, text, text, jsonb) from public;

grant execute on function public.current_org_ids() to authenticated, service_role;
grant execute on function public.has_org_role(uuid, text[]) to authenticated, service_role;
grant execute on function public.can_access_org(uuid) to authenticated, service_role;
grant execute on function public.shares_org_with(uuid) to authenticated, service_role;
grant execute on function public.is_platform_admin() to authenticated, service_role;
grant execute on function public.create_organization(text, text) to authenticated, service_role;
grant execute on function public.accept_organization_invitation(text) to authenticated, service_role;
grant execute on function public.create_notification(uuid, uuid, text, text, text, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();
create trigger organization_members_set_updated_at
  before update on public.organization_members
  for each row execute function public.set_updated_at();
create trigger organization_invitations_set_updated_at
  before update on public.organization_invitations
  for each row execute function public.set_updated_at();
create trigger system_settings_set_updated_at
  before update on public.system_settings
  for each row execute function public.set_updated_at();
create trigger notifications_set_updated_at
  before update on public.notifications
  for each row execute function public.set_updated_at();

create trigger audit_logs_append_only
  before update or delete on public.audit_logs
  for each row execute function public.reject_append_only_mutation();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_platform_admin());
create policy profiles_select_org_peers on public.profiles
  for select to authenticated
  using (public.shares_org_with(id));
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

alter table public.organizations enable row level security;
create policy organizations_select on public.organizations
  for select to authenticated
  using (public.can_access_org(id) or public.is_platform_admin());
create policy organizations_update on public.organizations
  for update to authenticated
  using (public.has_org_role(id, array['owner', 'admin']) or public.is_platform_admin())
  with check (public.has_org_role(id, array['owner', 'admin']) or public.is_platform_admin());
create policy organizations_delete on public.organizations
  for delete to authenticated
  using (public.has_org_role(id, array['owner']) or public.is_platform_admin());

alter table public.organization_members enable row level security;
create policy organization_members_select on public.organization_members
  for select to authenticated
  using (public.can_access_org(org_id) or public.is_platform_admin());
create policy organization_members_insert on public.organization_members
  for insert to authenticated
  with check (public.has_org_role(org_id, array['owner', 'admin']));
create policy organization_members_update on public.organization_members
  for update to authenticated
  using (
    public.has_org_role(org_id, array['owner'])
    or (public.has_org_role(org_id, array['admin']) and role <> 'owner')
  )
  with check (
    public.has_org_role(org_id, array['owner'])
    or (public.has_org_role(org_id, array['admin']) and role <> 'owner')
  );
create policy organization_members_delete on public.organization_members
  for delete to authenticated
  using (
    public.has_org_role(org_id, array['owner'])
    or (public.has_org_role(org_id, array['admin']) and role <> 'owner')
  );

alter table public.organization_invitations enable row level security;
create policy organization_invitations_select on public.organization_invitations
  for select to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']));
create policy organization_invitations_insert on public.organization_invitations
  for insert to authenticated
  with check (
    public.has_org_role(org_id, array['owner', 'admin'])
    and (invited_by is null or invited_by = auth.uid())
  );
create policy organization_invitations_update on public.organization_invitations
  for update to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']))
  with check (public.has_org_role(org_id, array['owner', 'admin']));
create policy organization_invitations_delete on public.organization_invitations
  for delete to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']));

alter table public.platform_admins enable row level security;
create policy platform_admins_select on public.platform_admins
  for select to authenticated
  using (public.is_platform_admin());

alter table public.system_settings enable row level security;
create policy system_settings_select on public.system_settings
  for select to authenticated
  using (public.is_platform_admin());

alter table public.notifications enable row level security;
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = auth.uid() and public.can_access_org(org_id));
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = auth.uid() and public.can_access_org(org_id))
  with check (user_id = auth.uid() and public.can_access_org(org_id));
create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (user_id = auth.uid() and public.can_access_org(org_id));

alter table public.audit_logs enable row level security;
create policy audit_logs_select_admins on public.audit_logs
  for select to authenticated
  using (
    public.is_platform_admin()
    or (
      org_id is not null
      and public.can_access_org(org_id)
      and public.has_org_role(org_id, array['owner', 'admin'])
    )
  );
create policy audit_logs_insert_members on public.audit_logs
  for insert to authenticated
  with check (
    (
      org_id is not null
      and public.can_access_org(org_id)
      and (actor_user_id is null or actor_user_id = auth.uid())
    )
    or (
      org_id is null
      and public.is_platform_admin()
      and actor_user_id = auth.uid()
    )
  );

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

-- 0003_outreach.sql
-- Email templates, campaigns, sequences, delivery events and conversations.

create table if not exists public.email_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  subject text not null,
  body text not null,
  tone text,
  language text not null default 'en',
  is_demo boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_templates_name_check check (length(btrim(name)) >= 2)
);
create index if not exists email_templates_org_created_idx
  on public.email_templates (org_id, created_at desc);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  status text not null default 'draft',
  business_profile_id uuid references public.business_profiles (id) on delete set null,
  icp_profile_id uuid references public.icp_profiles (id) on delete set null,
  budget_amount numeric(12, 2) not null default 0 check (budget_amount >= 0),
  daily_send_limit integer not null default 50 check (daily_send_limit > 0),
  sending_window_start time not null default '09:00',
  sending_window_end time not null default '17:00',
  timezone text not null default 'UTC',
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaigns_status_check check (status in (
    'draft', 'discovery', 'review', 'scheduled', 'active',
    'paused', 'completed', 'failed', 'archived'
  )),
  constraint campaigns_name_check check (length(btrim(name)) >= 2)
);
create index if not exists campaigns_org_status_idx
  on public.campaigns (org_id, status, created_at desc);

create table if not exists public.campaign_sequences (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  day_offset integer not null default 0 check (day_offset >= 0),
  channel text not null default 'email',
  template_id uuid references public.email_templates (id) on delete set null,
  subject text,
  body text,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, day_offset),
  constraint campaign_sequences_channel_check check (channel in ('email'))
);
create index if not exists campaign_sequences_campaign_idx
  on public.campaign_sequences (campaign_id, day_offset);

create table if not exists public.campaign_leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, lead_id),
  constraint campaign_leads_status_check check (status in (
    'pending', 'active', 'replied', 'bounced', 'suppressed', 'completed', 'removed'
  ))
);
create index if not exists campaign_leads_org_idx
  on public.campaign_leads (org_id, campaign_id, status);

create table if not exists public.campaign_emails (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  campaign_lead_id uuid references public.campaign_leads (id) on delete cascade,
  sequence_id uuid references public.campaign_sequences (id) on delete set null,
  lead_id uuid not null references public.leads (id) on delete cascade,
  provider_message_id text,
  status text not null default 'queued',
  subject text not null,
  body text not null,
  scheduled_at timestamptz,
  sent_at timestamptz,
  error text,
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_emails_status_check check (status in (
    'queued', 'scheduled', 'sent', 'delivered', 'bounced', 'complained',
    'failed', 'cancelled'
  ))
);
create index if not exists campaign_emails_org_status_idx
  on public.campaign_emails (org_id, status, scheduled_at);
create index if not exists campaign_emails_lead_idx
  on public.campaign_emails (org_id, lead_id, created_at desc);

create table if not exists public.email_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  campaign_email_id uuid references public.campaign_emails (id) on delete cascade,
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);
create index if not exists email_events_org_type_idx
  on public.email_events (org_id, event_type, occurred_at desc);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete set null,
  subject text,
  status text not null default 'open',
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, lead_id),
  constraint conversations_status_check check (status in ('open', 'snoozed', 'closed'))
);
create index if not exists conversations_org_last_message_idx
  on public.conversations (org_id, last_message_at desc);

create table if not exists public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  direction text not null,
  body text not null,
  classification text,
  provider_message_id text,
  sent_by uuid references auth.users (id) on delete set null,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint conversation_messages_direction_check check (direction in ('inbound', 'outbound')),
  constraint conversation_messages_classification_check check (
    classification is null or classification in (
      'interested', 'not_interested', 'meeting_requested', 'needs_more_information',
      'follow_up_later', 'out_of_office', 'unsubscribe', 'other'
    )
  )
);
create index if not exists conversation_messages_conversation_idx
  on public.conversation_messages (conversation_id, created_at);

create table if not exists public.lead_notes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  author_user_id uuid references auth.users (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lead_notes_body_check check (length(btrim(body)) >= 1)
);
create index if not exists lead_notes_lead_idx
  on public.lead_notes (lead_id, created_at desc);

create table if not exists public.lead_status_history (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid references auth.users (id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists lead_status_history_lead_idx
  on public.lead_status_history (lead_id, created_at desc);

do $$
declare
  t text;
begin
  foreach t in array array[
    'email_templates', 'campaigns', 'campaign_sequences', 'campaign_leads',
    'campaign_emails', 'conversations', 'lead_notes'
  ] loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I', t, t);
    execute format(
      'create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t, t
    );
  end loop;
end $$;

alter table public.email_templates enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_sequences enable row level security;
alter table public.campaign_leads enable row level security;
alter table public.campaign_emails enable row level security;
alter table public.email_events enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_messages enable row level security;
alter table public.lead_notes enable row level security;
alter table public.lead_status_history enable row level security;

create policy email_templates_select on public.email_templates
  for select to authenticated using (public.can_access_org(org_id));
create policy email_templates_write on public.email_templates
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

create policy campaigns_select on public.campaigns
  for select to authenticated using (public.can_access_org(org_id));
create policy campaigns_insert on public.campaigns
  for insert to authenticated with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy campaigns_update on public.campaigns
  for update to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy campaigns_delete on public.campaigns
  for delete to authenticated using (public.has_org_role(org_id, array['owner', 'admin']));

create policy campaign_sequences_select on public.campaign_sequences
  for select to authenticated using (public.can_access_org(org_id));
create policy campaign_sequences_write on public.campaign_sequences
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

create policy campaign_leads_select on public.campaign_leads
  for select to authenticated using (public.can_access_org(org_id));
create policy campaign_leads_write on public.campaign_leads
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

create policy campaign_emails_select on public.campaign_emails
  for select to authenticated using (public.can_access_org(org_id));
create policy campaign_emails_write on public.campaign_emails
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

create policy email_events_select on public.email_events
  for select to authenticated using (public.can_access_org(org_id));

create policy conversations_select on public.conversations
  for select to authenticated using (public.can_access_org(org_id));
create policy conversations_insert on public.conversations
  for insert to authenticated with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy conversations_update on public.conversations
  for update to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager', 'member']));

create policy conversation_messages_select on public.conversation_messages
  for select to authenticated using (public.can_access_org(org_id));
create policy conversation_messages_insert on public.conversation_messages
  for insert to authenticated with check (public.has_org_role(org_id, array['owner', 'admin', 'manager', 'member']));

create policy lead_notes_select on public.lead_notes
  for select to authenticated using (public.can_access_org(org_id));
create policy lead_notes_write on public.lead_notes
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager', 'member']));

create policy lead_status_history_select on public.lead_status_history
  for select to authenticated using (public.can_access_org(org_id));
create policy lead_status_history_insert on public.lead_status_history
  for insert to authenticated with check (public.has_org_role(org_id, array['owner', 'admin', 'manager', 'member']));

-- 0004_meetings_billing.sql
-- Meetings, integrations, wallets, immutable ledgers and background jobs.

create table if not exists public.calendar_connections (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null default 'google',
  provider_account_email text,
  credential_reference text,
  status text not null default 'disconnected',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, user_id, provider),
  constraint calendar_connections_status_check
    check (status in ('disconnected', 'connected', 'error'))
);

create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  lead_id uuid references public.leads (id) on delete set null,
  conversation_id uuid references public.conversations (id) on delete set null,
  calendar_connection_id uuid references public.calendar_connections (id) on delete set null,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null default 'UTC',
  status text not null default 'proposed',
  provider_event_id text,
  meeting_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meetings_time_check check (ends_at > starts_at),
  constraint meetings_status_check
    check (status in ('proposed', 'confirmed', 'rescheduled', 'cancelled', 'completed'))
);
create index if not exists meetings_org_starts_idx
  on public.meetings (org_id, starts_at);

create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null unique references public.organizations (id) on delete cascade,
  balance_credits integer not null default 0 check (balance_credits >= 0),
  currency text not null default 'USD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.create_org_wallet()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.wallets (org_id)
  values (new.id)
  on conflict (org_id) do nothing;
  return new;
end;
$$;

drop trigger if exists organizations_create_wallet on public.organizations;
create trigger organizations_create_wallet
  after insert on public.organizations
  for each row execute function public.create_org_wallet();

insert into public.wallets (org_id)
select id from public.organizations
on conflict (org_id) do nothing;

create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  wallet_id uuid not null references public.wallets (id) on delete cascade,
  amount_credits integer not null,
  reason text not null,
  reference text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists credit_transactions_org_created_idx
  on public.credit_transactions (org_id, created_at desc);

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  provider text not null default 'paystack',
  provider_reference text not null unique,
  amount numeric(14, 2) not null check (amount >= 0),
  currency text not null default 'USD',
  status text not null default 'pending',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint payment_transactions_status_check
    check (status in ('pending', 'success', 'failed', 'refunded', 'abandoned'))
);
create index if not exists payment_transactions_org_created_idx
  on public.payment_transactions (org_id, created_at desc);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  plan text not null,
  status text not null default 'active',
  current_period_start timestamptz,
  current_period_end timestamptz,
  provider_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscriptions_status_check
    check (status in ('trialing', 'active', 'past_due', 'cancelled', 'expired'))
);
create index if not exists subscriptions_org_idx
  on public.subscriptions (org_id, status);

create table if not exists public.integrations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  provider text not null,
  status text not null default 'disconnected',
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, provider),
  constraint integrations_status_check
    check (status in ('disconnected', 'connected', 'error', 'demo'))
);

create table if not exists public.provider_usage (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations (id) on delete set null,
  provider text not null,
  operation text not null,
  units integer not null default 0 check (units >= 0),
  unit text not null default 'request',
  cost_amount numeric(12, 4) not null default 0 check (cost_amount >= 0),
  currency text not null default 'USD',
  success boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists provider_usage_org_created_idx
  on public.provider_usage (org_id, created_at desc);
create index if not exists provider_usage_provider_idx
  on public.provider_usage (provider, operation, created_at desc);

create table if not exists public.background_jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations (id) on delete cascade,
  type text not null,
  status text not null default 'pending',
  progress integer not null default 0 check (progress between 0 and 100),
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  error text,
  attempts integer not null default 0 check (attempts >= 0),
  idempotency_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint background_jobs_status_check
    check (status in ('pending', 'waiting', 'active', 'completed', 'failed', 'cancelled'))
);
create unique index if not exists background_jobs_idempotency_unique_idx
  on public.background_jobs (org_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists background_jobs_org_status_idx
  on public.background_jobs (org_id, status, created_at desc);
create index if not exists background_jobs_type_status_idx
  on public.background_jobs (type, status);

create table if not exists public.suppression_lists (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  email text,
  domain text,
  reason text not null default 'manual',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint suppression_lists_target_check check (email is not null or domain is not null),
  constraint suppression_lists_reason_check
    check (reason in ('manual', 'unsubscribe', 'bounce', 'complaint', 'legal'))
);
create unique index if not exists suppression_lists_org_email_unique_idx
  on public.suppression_lists (org_id, lower(email))
  where email is not null;
create unique index if not exists suppression_lists_org_domain_unique_idx
  on public.suppression_lists (org_id, lower(domain))
  where domain is not null;

create table if not exists public.unsubscribe_records (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  email text not null,
  reason text,
  token text not null unique,
  created_at timestamptz not null default now()
);
create unique index if not exists unsubscribe_records_org_email_unique_idx
  on public.unsubscribe_records (org_id, lower(email));

do $$
declare
  t text;
begin
  foreach t in array array[
    'calendar_connections', 'meetings', 'wallets', 'subscriptions', 'integrations',
    'background_jobs'
  ] loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I', t, t);
    execute format(
      'create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t, t
    );
  end loop;
end $$;

-- Ledger tables and audit trail are append-only at the database level.
create trigger credit_transactions_append_only
  before update or delete on public.credit_transactions
  for each row execute function public.reject_append_only_mutation();
create trigger payment_transactions_append_only
  before update or delete on public.payment_transactions
  for each row execute function public.reject_append_only_mutation();
create trigger unsubscribe_records_append_only
  before update or delete on public.unsubscribe_records
  for each row execute function public.reject_append_only_mutation();

alter table public.calendar_connections enable row level security;
alter table public.meetings enable row level security;
alter table public.wallets enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.subscriptions enable row level security;
alter table public.integrations enable row level security;
alter table public.provider_usage enable row level security;
alter table public.background_jobs enable row level security;
alter table public.suppression_lists enable row level security;
alter table public.unsubscribe_records enable row level security;

create policy calendar_connections_select on public.calendar_connections
  for select to authenticated using (public.can_access_org(org_id));
create policy calendar_connections_write on public.calendar_connections
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin']))
  with check (public.has_org_role(org_id, array['owner', 'admin']));

create policy meetings_select on public.meetings
  for select to authenticated using (public.can_access_org(org_id));
create policy meetings_write on public.meetings
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager', 'member']));

create policy wallets_select on public.wallets
  for select to authenticated using (public.can_access_org(org_id));

create policy credit_transactions_select on public.credit_transactions
  for select to authenticated using (public.can_access_org(org_id));

create policy payment_transactions_select on public.payment_transactions
  for select to authenticated using (public.has_org_role(org_id, array['owner', 'admin']));

create policy subscriptions_select on public.subscriptions
  for select to authenticated using (public.has_org_role(org_id, array['owner', 'admin']));

create policy integrations_select on public.integrations
  for select to authenticated using (public.can_access_org(org_id));
create policy integrations_write on public.integrations
  for all to authenticated using (public.has_org_role(org_id, array['owner', 'admin']))
  with check (public.has_org_role(org_id, array['owner', 'admin']));

create policy provider_usage_select on public.provider_usage
  for select to authenticated using (org_id is not null and public.can_access_org(org_id));

create policy background_jobs_select on public.background_jobs
  for select to authenticated using (org_id is not null and public.can_access_org(org_id));

create policy suppression_lists_select on public.suppression_lists
  for select to authenticated using (public.can_access_org(org_id));

create policy unsubscribe_records_select on public.unsubscribe_records
  for select to authenticated using (public.can_access_org(org_id));

-- 0005_phase2.sql
-- Allow authenticated workspace managers to create tracked background jobs.
-- Worker-side status/result updates continue to use the service-role client.

drop policy if exists background_jobs_insert on public.background_jobs;
create policy background_jobs_insert on public.background_jobs
  for insert to authenticated
  with check (
    org_id is not null
    and public.has_org_role(org_id, array['owner', 'admin', 'manager'])
  );

-- 0006_phase3.sql
-- AI email drafts, campaign approval states, delivery bookkeeping and
-- authenticated suppression management.

create table if not exists public.email_drafts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  business_profile_id uuid references public.business_profiles (id) on delete set null,
  campaign_id uuid references public.campaigns (id) on delete set null,
  sequence_id uuid references public.campaign_sequences (id) on delete set null,
  rewritten_from_id uuid references public.email_drafts (id) on delete set null,
  channel text not null default 'email',
  purpose text not null default 'intro',
  tone text,
  subject text not null,
  body text not null,
  status text not null default 'draft',
  provider text,
  model text,
  is_demo boolean not null default false,
  demo_source text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_drafts_channel_check check (channel in ('email')),
  constraint email_drafts_purpose_check check (purpose in ('intro', 'follow_up', 'rewrite')),
  constraint email_drafts_status_check
    check (status in ('draft', 'approved', 'rejected', 'archived')),
  constraint email_drafts_subject_check check (length(btrim(subject)) >= 1),
  constraint email_drafts_body_check check (length(btrim(body)) >= 1)
);
create index if not exists email_drafts_org_created_idx
  on public.email_drafts (org_id, created_at desc);
create index if not exists email_drafts_org_lead_idx
  on public.email_drafts (org_id, lead_id, created_at desc);
create index if not exists email_drafts_org_status_idx
  on public.email_drafts (org_id, status, created_at desc);

alter table public.campaigns
  add column if not exists requires_verified_email boolean not null default true;
alter table public.campaigns
  add column if not exists review_notes text;

alter table public.campaigns
  drop constraint if exists campaigns_status_check;
alter table public.campaigns
  add constraint campaigns_status_check check (status in (
    'draft', 'discovery', 'review', 'approved', 'scheduled', 'active',
    'paused', 'completed', 'failed', 'archived'
  ));

alter table public.campaign_emails
  add column if not exists draft_id uuid references public.email_drafts (id) on delete set null;
alter table public.campaign_emails
  add column if not exists provider text;
alter table public.campaign_emails
  add column if not exists is_demo boolean not null default false;
alter table public.campaign_emails
  add column if not exists attempts integer not null default 0 check (attempts >= 0);
alter table public.campaign_emails
  add column if not exists last_attempt_at timestamptz;

alter table public.campaign_emails
  drop constraint if exists campaign_emails_status_check;
alter table public.campaign_emails
  add constraint campaign_emails_status_check check (status in (
    'queued', 'scheduled', 'sending', 'sent', 'delivered', 'bounced',
    'complained', 'failed', 'cancelled', 'suppressed'
  ));

create index if not exists campaign_emails_due_idx
  on public.campaign_emails (campaign_id, status, scheduled_at);

do $$
declare
  t text;
begin
  foreach t in array array['email_drafts'] loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I', t, t);
    execute format(
      'create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t, t
    );
  end loop;
end $$;

alter table public.email_drafts enable row level security;

create policy email_drafts_select on public.email_drafts
  for select to authenticated using (public.can_access_org(org_id));
create policy email_drafts_insert on public.email_drafts
  for insert to authenticated with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy email_drafts_update on public.email_drafts
  for update to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
create policy email_drafts_delete on public.email_drafts
  for delete to authenticated using (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

-- Suppression rows can be read by every workspace member but only changed by
-- owners, admins and managers. The public unsubscribe route writes through the
-- service-role client and never exposes the service key to the browser.
drop policy if exists suppression_lists_insert on public.suppression_lists;
create policy suppression_lists_insert on public.suppression_lists
  for insert to authenticated
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

drop policy if exists suppression_lists_delete on public.suppression_lists;
create policy suppression_lists_delete on public.suppression_lists
  for delete to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin', 'manager']));

-- 0007_phase4.sql
-- Phase 4: inbound reply classification, human-approved reply drafts, and
-- meeting booking. Replies are never sent automatically: a stored draft must be
-- reviewed, approved, and explicitly confirmed before the provider is called.

alter table public.conversation_messages
  add column if not exists classification_confidence numeric(4, 3),
  add column if not exists classification_source text,
  add column if not exists classified_at timestamptz,
  add column if not exists provider text,
  add column if not exists is_demo boolean not null default false;

do $$
begin
  alter table public.conversation_messages
    add constraint conversation_messages_confidence_check
    check (
      classification_confidence is null
      or (classification_confidence >= 0 and classification_confidence <= 1)
    );
exception
  when duplicate_object then null;
end $$;

create index if not exists conversation_messages_classification_idx
  on public.conversation_messages (org_id, classification, created_at desc);

create unique index if not exists conversation_messages_provider_id_unique_idx
  on public.conversation_messages (org_id, provider, provider_message_id)
  where provider_message_id is not null and provider is not null;

create table if not exists public.reply_drafts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  source_message_id uuid references public.conversation_messages (id) on delete set null,
  subject text,
  body text not null,
  status text not null default 'draft',
  provider text,
  model text,
  is_demo boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  sent_message_id uuid references public.conversation_messages (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reply_drafts_body_check check (length(btrim(body)) >= 1),
  constraint reply_drafts_status_check
    check (status in ('draft', 'approved', 'sending', 'rejected', 'sent', 'cancelled')),
  constraint reply_drafts_approval_check
    check (
      status not in ('approved', 'sending')
      or (approved_by is not null and approved_at is not null)
    )
);
create index if not exists reply_drafts_conversation_idx
  on public.reply_drafts (conversation_id, created_at desc);
create index if not exists reply_drafts_org_status_idx
  on public.reply_drafts (org_id, status, created_at desc);

drop trigger if exists reply_drafts_set_updated_at on public.reply_drafts;
create trigger reply_drafts_set_updated_at
  before update on public.reply_drafts
  for each row execute function public.set_updated_at();

alter table public.meetings
  add column if not exists provider text,
  add column if not exists is_demo boolean not null default false,
  add column if not exists created_by uuid references auth.users (id) on delete set null,
  add column if not exists confirmed_at timestamptz,
  add column if not exists cancelled_at timestamptz,
  add column if not exists notes text;

create index if not exists meetings_org_status_idx
  on public.meetings (org_id, status, starts_at);

alter table public.reply_drafts enable row level security;

create policy reply_drafts_select on public.reply_drafts
  for select to authenticated using (public.can_access_org(org_id));
create policy reply_drafts_write on public.reply_drafts
  for all to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin', 'manager', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager', 'member']));

-- Humans may correct a classification, but inbound bodies stay immutable for
-- regular members; only owners, admins, and managers can update a message row.
create policy conversation_messages_update on public.conversation_messages
  for update to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin', 'manager']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'manager']));
