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
