-- Creator-controlled scheduled releases. Scheduling keeps the release private until its due time.
alter table public.tracks
  add column if not exists scheduled_at timestamptz;

create index if not exists tracks_due_scheduled_release_idx
  on public.tracks (scheduled_at)
  where status = 'scheduled'::public.track_status;

create or replace function public.guard_scheduled_track_changes()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and (new.scheduled_at is distinct from old.scheduled_at
       or new.status = 'scheduled'::public.track_status
       or old.status = 'scheduled'::public.track_status)
     and coalesce(current_setting('app.allow_scheduled_release_write', true), '') <> 'on' then
    raise exception 'Scheduled release changes must use the secure scheduling controls'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists tracks_guard_scheduled_changes on public.tracks;
create trigger tracks_guard_scheduled_changes
before update of scheduled_at, status on public.tracks
for each row execute function public.guard_scheduled_track_changes();
revoke all on function public.guard_scheduled_track_changes() from public, anon, authenticated;

create or replace function public.guard_track_ai_screening()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_screen_status text;
  v_controls jsonb;
begin
  v_controls := app_private.current_release_controls();
  if not coalesce((v_controls->>'ai_detection_enabled')::boolean, true) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status is distinct from 'draft'::public.track_status then
      raise exception 'New releases must start as private drafts and pass AI screening before submission'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if new.status in ('scheduled'::public.track_status, 'under_review'::public.track_status, 'published'::public.track_status)
     and old.status is distinct from new.status then
    select s.status into v_screen_status
    from public.track_ai_screenings s
    where s.track_id = new.id;

    if v_screen_status is distinct from 'clear'
       and not (new.status = 'published'::public.track_status and v_screen_status = 'legacy_unscanned') then
      raise exception 'AI audio screening must pass before a release can be scheduled or published. Current status: %',
        coalesce(v_screen_status, 'not_scanned') using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create or replace function app_private.schedule_track_release(p_track_id uuid, p_publish_at timestamptz)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_track public.tracks%rowtype;
  v_ai_enabled boolean;
begin
  if v_actor is null then
    raise exception 'Sign in is required to schedule a release' using errcode = '42501';
  end if;
  if p_publish_at is null or p_publish_at < pg_catalog.now() + interval '5 minutes'
     or p_publish_at > pg_catalog.now() + interval '365 days' then
    raise exception 'Choose a release time at least 5 minutes and no more than 365 days from now';
  end if;

  select * into v_track
  from public.tracks
  where id = p_track_id and creator_id = v_actor
  for update;
  if not found then raise exception 'This release does not belong to your account' using errcode = '42501'; end if;
  if v_track.status not in ('draft'::public.track_status, 'rejected'::public.track_status) then
    raise exception 'Only a private draft or rejected release can be scheduled';
  end if;

  select ai_detection_enabled into v_ai_enabled
  from app_private.platform_release_controls where singleton = true;
  if v_ai_enabled is null then raise exception 'Platform release controls are unavailable'; end if;
  if v_ai_enabled and not exists (
    select 1 from public.track_ai_screenings s
    where s.track_id = p_track_id and s.creator_id = v_actor and s.status = 'clear'
  ) then
    raise exception 'AI audio screening must complete successfully before scheduling this release';
  end if;

  perform pg_catalog.set_config('app.allow_scheduled_release_write', 'on', true);
  update public.tracks
  set status = 'scheduled'::public.track_status,
      scheduled_at = p_publish_at,
      updated_at = pg_catalog.now()
  where id = p_track_id and creator_id = v_actor;

  return p_publish_at;
end;
$$;
revoke all on function app_private.schedule_track_release(uuid,timestamptz) from public, anon, authenticated;
grant execute on function app_private.schedule_track_release(uuid,timestamptz) to authenticated;

create or replace function public.schedule_track_release(p_track_id uuid, p_publish_at timestamptz)
returns timestamptz
language sql
security invoker
set search_path = ''
as $$ select app_private.schedule_track_release(p_track_id, p_publish_at); $$;
revoke all on function public.schedule_track_release(uuid,timestamptz) from public, anon;
grant execute on function public.schedule_track_release(uuid,timestamptz) to authenticated;

create or replace function app_private.cancel_scheduled_track_release(p_track_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'Sign in is required' using errcode = '42501'; end if;
  perform 1 from public.tracks
  where id = p_track_id and creator_id = v_actor and status = 'scheduled'::public.track_status
  for update;
  if not found then raise exception 'Scheduled release not found for this account' using errcode = '42501'; end if;
  perform pg_catalog.set_config('app.allow_scheduled_release_write', 'on', true);
  update public.tracks
  set status = 'draft'::public.track_status, scheduled_at = null, updated_at = pg_catalog.now()
  where id = p_track_id and creator_id = v_actor;
end;
$$;
revoke all on function app_private.cancel_scheduled_track_release(uuid) from public, anon, authenticated;
grant execute on function app_private.cancel_scheduled_track_release(uuid) to authenticated;

create or replace function public.cancel_scheduled_track_release(p_track_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$ select app_private.cancel_scheduled_track_release(p_track_id); $$;
revoke all on function public.cancel_scheduled_track_release(uuid) from public, anon;
grant execute on function public.cancel_scheduled_track_release(uuid) to authenticated;

create or replace function app_private.process_due_scheduled_releases()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_track record;
  v_moderation boolean;
  v_ai boolean;
  v_target public.track_status;
  v_count integer := 0;
begin
  select moderation_enabled, ai_detection_enabled
  into v_moderation, v_ai
  from app_private.platform_release_controls
  where singleton = true;

  if v_moderation is null or v_ai is null then return 0; end if;
  v_target := case when v_moderation then 'under_review'::public.track_status else 'published'::public.track_status end;

  for v_track in
    select t.id
    from public.tracks t
    where t.status = 'scheduled'::public.track_status
      and t.scheduled_at <= pg_catalog.now()
      and (
        not v_ai
        or exists (
          select 1 from public.track_ai_screenings s
          where s.track_id = t.id and s.status = 'clear'
        )
      )
    order by t.scheduled_at
    for update of t skip locked
    limit 100
  loop
    perform pg_catalog.set_config('app.allow_scheduled_release_write', 'on', true);
    update public.tracks
    set status = v_target, updated_at = pg_catalog.now()
    where id = v_track.id and status = 'scheduled'::public.track_status;
    if found then v_count := v_count + 1; end if;
  end loop;
  return v_count;
end;
$$;
revoke all on function app_private.process_due_scheduled_releases() from public, anon, authenticated;

do $$
declare v_job_id bigint;
begin
  for v_job_id in select jobid from cron.job where jobname = 'soniqra-process-due-releases'
  loop
    perform cron.unschedule(v_job_id);
  end loop;
  perform cron.schedule(
    'soniqra-process-due-releases',
    '* * * * *',
    'select app_private.process_due_scheduled_releases();'
  );
end;
$$;
