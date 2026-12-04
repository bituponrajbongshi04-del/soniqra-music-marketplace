-- Store immutable moderation decisions and require actionable feedback for rejections.
create table public.track_review_decisions (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks(id) on delete cascade,
  reviewed_by uuid not null references public.profiles(id) on delete restrict,
  decision text not null check (decision in ('published', 'rejected')),
  reason text,
  created_at timestamptz not null default now(),
  constraint track_review_reason_check check (
    (decision = 'rejected' and reason is not null and char_length(btrim(reason)) between 10 and 1000)
    or (decision = 'published' and reason is null)
  )
);

create index track_review_decisions_track_created_idx
  on public.track_review_decisions (track_id, created_at desc);

alter table public.track_review_decisions enable row level security;
grant select, insert on public.track_review_decisions to authenticated;

create policy "Creators and moderators read track review decisions"
on public.track_review_decisions for select to authenticated
using (
  exists (
    select 1 from public.tracks t
    where t.id = track_id and t.creator_id = (select auth.uid())
  )
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role::text in ('admin', 'moderator')
  )
);

create policy "Only moderators insert track review decisions"
on public.track_review_decisions for insert to authenticated
with check (
  reviewed_by = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role::text in ('admin', 'moderator')
  )
);

create or replace function public.moderate_track(
  p_track_id uuid, p_decision text, p_reason text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_decision_id uuid;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_actor and p.role::text in ('admin', 'moderator')
  ) then
    raise exception 'Moderator access required' using errcode = '42501';
  end if;
  if p_decision not in ('published', 'rejected') then
    raise exception 'Invalid moderation decision' using errcode = '22023';
  end if;
  if p_decision = 'rejected' and (
    p_reason is null or char_length(btrim(p_reason)) not between 10 and 1000
  ) then
    raise exception 'Please provide a rejection reason between 10 and 1000 characters' using errcode = '22023';
  end if;
  if p_decision = 'published' then p_reason := null;
  else p_reason := btrim(p_reason);
  end if;

  update public.tracks
  set status = p_decision::public.track_status
  where id = p_track_id and status = 'under_review'::public.track_status;
  if not found then
    raise exception 'This release is no longer awaiting review' using errcode = 'P0002';
  end if;

  insert into public.track_review_decisions (track_id, reviewed_by, decision, reason)
  values (p_track_id, v_actor, p_decision, p_reason)
  returning id into v_decision_id;
  return v_decision_id;
end;
$$;

revoke all on function public.moderate_track(uuid, text, text) from public, anon;
grant execute on function public.moderate_track(uuid, text, text) to authenticated;
