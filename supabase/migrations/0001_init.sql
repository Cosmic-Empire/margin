-- Margin schema
-- Run this once in the Supabase SQL editor, or with `supabase db push`.
-- This rebuild replaces the old Orbit tables.

drop function if exists public.merge_people(uuid, uuid);
drop table if exists public.moments cascade;
drop table if exists public.notes cascade;
drop table if exists public.plan_blocks cascade;
drop table if exists public.nudges cascade;
drop table if exists public.corrections cascade;
drop table if exists public.api_tokens cascade;
drop table if exists public.items cascade;
drop table if exists public.captures cascade;
drop table if exists public.sources cascade;
drop table if exists public.people cascade;
drop table if exists public.push_subscriptions cascade;
drop table if exists public.profiles cascade;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  timezone text not null default 'America/New_York',
  quiet_start time not null default '22:00',
  quiet_end time not null default '07:00',
  digest_enabled boolean not null default true,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  daily_capacity_minutes integer not null default 120 check (daily_capacity_minutes between 15 and 720),
  created_at timestamptz not null default now()
);

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  type text check (type in ('extension', 'web', 'canvas_feed', 'email_forward', 'api', 'calendar')) not null,
  label text,
  config jsonb not null default '{}',
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.captures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  source_id uuid references public.sources on delete set null,
  source_url text,
  page_title text,
  excerpt text,
  content_hash text,
  created_at timestamptz not null default now()
);

create table public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  name text not null,
  last_contacted_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  capture_id uuid references public.captures on delete set null,
  person_id uuid references public.people on delete set null,
  kind text not null check (kind in ('deadline', 'event', 'payment', 'return', 'renewal', 'followup', 'promise', 'errand', 'read_later')),
  title text not null,
  due_at timestamptz,
  ends_at timestamptz,
  location text,
  amount_cents integer,
  notes text,
  source_url text,
  confidence real,
  status text not null default 'proposed' check (status in ('proposed', 'open', 'snoozed', 'done', 'dismissed')),
  effort_minutes integer check (effort_minutes is null or effort_minutes between 5 and 1440),
  dedupe_key text,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

create table public.nudges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  item_id uuid references public.items on delete cascade not null,
  fire_at timestamptz not null,
  text text not null,
  channel text not null default 'push',
  sent_at timestamptz,
  acted_at timestamptz,
  action text check (action in ('done', 'snooze', 'dismiss'))
);

create table public.plan_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  item_id uuid references public.items on delete cascade not null,
  starts_at timestamptz not null,
  minutes integer not null,
  status text not null default 'planned' check (status in ('planned', 'done', 'skipped')),
  manual boolean not null default false
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  endpoint text not null unique,
  keys jsonb not null,
  device_label text,
  created_at timestamptz not null default now()
);

create table public.api_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  token_hash text not null unique,
  label text,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.corrections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  item_id uuid references public.items on delete cascade,
  field text not null,
  before text,
  after text,
  created_at timestamptz not null default now()
);

create index items_user_status_due_idx on public.items (user_id, status, due_at);
create index items_user_created_idx on public.items (user_id, created_at desc);
create index captures_user_created_idx on public.captures (user_id, created_at desc);
create index nudges_pending_idx on public.nudges (fire_at) where sent_at is null;
create index nudges_item_idx on public.nudges (item_id);
create index nudges_user_idx on public.nudges (user_id);
create index plan_blocks_user_starts_idx on public.plan_blocks (user_id, starts_at);
create index corrections_item_idx on public.corrections (item_id, created_at);
create index sources_user_idx on public.sources (user_id);
create index people_user_idx on public.people (user_id);

-- Row level security: one policy per table, owner only.
alter table public.profiles enable row level security;
alter table public.sources enable row level security;
alter table public.captures enable row level security;
alter table public.people enable row level security;
alter table public.items enable row level security;
alter table public.nudges enable row level security;
alter table public.plan_blocks enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.api_tokens enable row level security;
alter table public.corrections enable row level security;

create policy "Users manage their own profile" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "Users manage their own sources" on public.sources
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own captures" on public.captures
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own people" on public.people
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own items" on public.items
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own nudges" on public.nudges
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own plan blocks" on public.plan_blocks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own push subscriptions" on public.push_subscriptions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own api tokens" on public.api_tokens
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own corrections" on public.corrections
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on table public.profiles from anon;
revoke all on table public.sources from anon;
revoke all on table public.captures from anon;
revoke all on table public.people from anon;
revoke all on table public.items from anon;
revoke all on table public.nudges from anon;
revoke all on table public.plan_blocks from anon;
revoke all on table public.push_subscriptions from anon;
revoke all on table public.api_tokens from anon;
revoke all on table public.corrections from anon;

grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.sources to authenticated;
grant select, insert, update, delete on table public.captures to authenticated;
grant select, insert, update, delete on table public.people to authenticated;
grant select, insert, update, delete on table public.items to authenticated;
grant select, insert, update, delete on table public.nudges to authenticated;
grant select, insert, update, delete on table public.plan_blocks to authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;
grant select, insert, update, delete on table public.api_tokens to authenticated;
grant select, insert, update, delete on table public.corrections to authenticated;

-- Create a profile row when a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
