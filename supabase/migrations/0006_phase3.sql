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
