-- Store private AI music screening results and enforce a screening gate.
create table public.track_ai_screenings (
  track_id uuid primary key references public.tracks(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete restrict,
  detector text not null default 'resemble_music_detection',
  status text not null check (status in ('pending','clear','flagged','error','legacy_unscanned')),
  is_ai boolean,
  ai_score numeric(6,5) check (ai_score is null or ai_score between 0 and 1),
  detected_model text,
  provider_request_id text,
  error_code text,
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint track_ai_screenings_result_check check (
    (status = 'flagged' and is_ai is true)
    or (status = 'clear' and is_ai is false)
    or (status in ('pending','error','legacy_unscanned') and is_ai is null)
  )
);

create index track_ai_screenings_creator_status_idx
  on public.track_ai_screenings (creator_id, status, updated_at desc);

insert into public.track_ai_screenings (track_id, creator_id, status, result)
select id, creator_id, 'legacy_unscanned', '{"grandfathered":true,"note":"Existing release predates automated AI screening"}'::jsonb
from public.tracks
on conflict (track_id) do nothing;

alter table public.track_ai_screenings enable row level security;
grant select on public.track_ai_screenings to authenticated;
revoke insert, update, delete on public.track_ai_screenings from anon, authenticated;

create policy "Creators and staff read AI screening results"
on public.track_ai_screenings
for select
to authenticated
using (
  creator_id = (select auth.uid())
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role::text in ('admin','moderator')
  )
);

create or replace function public.guard_track_ai_screening()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_screen_status text;
begin
  if new.status = 'under_review'::public.track_status
     and old.status is distinct from new.status then
    select s.status into v_screen_status
    from public.track_ai_screenings s
    where s.track_id = new.id;

    if v_screen_status is distinct from 'clear' then
      raise exception 'AI audio screening must pass before a release can be submitted. Current screening status: %',
        coalesce(v_screen_status, 'not_scanned')
        using errcode = '23514';
    end if;
  end if;

  if new.status = 'published'::public.track_status
     and old.status is distinct from new.status then
    select s.status into v_screen_status
    from public.track_ai_screenings s
    where s.track_id = new.id;

    if v_screen_status is distinct from 'clear'
       and v_screen_status is distinct from 'legacy_unscanned' then
      raise exception 'This release cannot be published until AI audio screening is clear'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists tracks_require_ai_screening on public.tracks;
create trigger tracks_require_ai_screening
before update of status on public.tracks
for each row execute function public.guard_track_ai_screening();

revoke all on function public.guard_track_ai_screening() from public, anon, authenticated;
