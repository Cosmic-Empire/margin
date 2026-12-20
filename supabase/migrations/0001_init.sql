-- Orbit initial schema
-- Run this once in the Supabase SQL editor, or with `supabase db push`.

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  name text not null,
  last_contacted_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  person_id uuid references public.people on delete cascade,
  raw_text text not null,
  created_at timestamptz default now()
);

create table if not exists public.moments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null default auth.uid(),
  person_id uuid references public.people on delete cascade not null,
  note_id uuid references public.notes on delete cascade,
  kind text check (kind in ('event', 'status', 'fact', 'promise')) not null,
  summary text not null,
  event_at timestamptz,
  nudge_at timestamptz,
  nudge_text text,
  status text default 'open' check (status in ('open', 'done', 'dismissed')),
  created_at timestamptz default now()
);

create index if not exists people_user_id_idx
  on public.people (user_id);

create index if not exists notes_user_person_created_idx
  on public.notes (user_id, person_id, created_at desc);

create index if not exists moments_person_created_idx
  on public.moments (person_id, created_at desc);

create index if not exists moments_user_status_nudge_idx
  on public.moments (user_id, status, nudge_at)
  where nudge_at is not null;

-- Row level security: each user can only touch their own rows.

alter table public.people enable row level security;
alter table public.notes enable row level security;
alter table public.moments enable row level security;

drop policy if exists "Users manage their own people" on public.people;
create policy "Users manage their own people"
  on public.people
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own notes" on public.notes;
create policy "Users manage their own notes"
  on public.notes
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own moments" on public.moments;
create policy "Users manage their own moments"
  on public.moments
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on table public.people from anon;
revoke all on table public.notes from anon;
revoke all on table public.moments from anon;

grant select, insert, update, delete on table public.people to authenticated;
grant select, insert, update, delete on table public.notes to authenticated;
grant select, insert, update, delete on table public.moments to authenticated;

-- Merge moves every note and follow-up from one person to another, then removes
-- the source person. It runs as the signed-in user, so RLS still applies.
create or replace function public.merge_people(
  p_source_id uuid,
  p_target_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_source_last_contacted timestamptz;
begin
  if p_source_id = p_target_id then
    raise exception 'Cannot merge a person into themselves';
  end if;

  select p.last_contacted_at
    into v_source_last_contacted
    from public.people p
   where p.id = p_source_id
     and p.user_id = (select auth.uid());

  if not found then
    raise exception 'Source person not found';
  end if;

  if not exists (
    select 1
      from public.people p
     where p.id = p_target_id
       and p.user_id = (select auth.uid())
  ) then
    raise exception 'Target person not found';
  end if;

  update public.notes
     set person_id = p_target_id
   where person_id = p_source_id
     and user_id = (select auth.uid());

  update public.moments
     set person_id = p_target_id
   where person_id = p_source_id
     and user_id = (select auth.uid());

  update public.people p
     set last_contacted_at = case
       when p.last_contacted_at is null then v_source_last_contacted
       when v_source_last_contacted is null then p.last_contacted_at
       else greatest(p.last_contacted_at, v_source_last_contacted)
     end
   where p.id = p_target_id
     and p.user_id = (select auth.uid());

  delete from public.people p
   where p.id = p_source_id
     and p.user_id = (select auth.uid());

  return p_target_id;
end;
$$;

revoke all on function public.merge_people(uuid, uuid) from public;
revoke all on function public.merge_people(uuid, uuid) from anon;
grant execute on function public.merge_people(uuid, uuid) to authenticated;
