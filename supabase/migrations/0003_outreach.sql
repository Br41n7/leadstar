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
