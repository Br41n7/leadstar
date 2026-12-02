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
