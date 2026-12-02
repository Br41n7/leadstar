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
