-- Admin-controlled release moderation and AI screening switches.
-- Defaults preserve current behaviour: human moderation ON and AI detection ON.
create table if not exists app_private.platform_release_controls (
  singleton boolean primary key default true check (singleton),
  moderation_enabled boolean not null default true,
  ai_detection_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into app_private.platform_release_controls(singleton,moderation_enabled,ai_detection_enabled)
values(true,true,true) on conflict(singleton) do nothing;
revoke all on app_private.platform_release_controls from public,anon,authenticated;

-- Publicly readable, non-sensitive settings; private storage remains inaccessible.
create or replace function app_private.read_release_controls()
returns jsonb language sql stable security definer set search_path=''
as $$
  select jsonb_build_object('moderation_enabled',c.moderation_enabled,'ai_detection_enabled',c.ai_detection_enabled,'updated_at',c.updated_at)
  from app_private.platform_release_controls c where c.singleton=true;
$$;
revoke all on function app_private.read_release_controls() from public,anon,authenticated;
grant usage on schema app_private to anon,authenticated;
grant execute on function app_private.read_release_controls() to anon,authenticated;

create or replace function public.get_release_controls()
returns jsonb language sql stable security invoker set search_path=''
as $$ select app_private.read_release_controls(); $$;
revoke all on function public.get_release_controls() from public;
grant execute on function public.get_release_controls() to anon,authenticated;

-- Privileged update implementation is private; the exposed wrapper is invoker-only.
create or replace function app_private.admin_update_release_controls(p_moderation_enabled boolean,p_ai_detection_enabled boolean)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_result jsonb;
begin
  if v_actor is null or not exists(select 1 from public.profiles p where p.id=v_actor and p.role='admin'::public.account_role) then
    raise exception 'Only an administrator can change platform release controls' using errcode='42501';
  end if;
  if p_moderation_enabled is null or p_ai_detection_enabled is null then raise exception 'Both platform control values are required'; end if;
  update app_private.platform_release_controls
  set moderation_enabled=p_moderation_enabled,ai_detection_enabled=p_ai_detection_enabled,updated_at=pg_catalog.now(),updated_by=v_actor
  where singleton=true;
  select jsonb_build_object('moderation_enabled',moderation_enabled,'ai_detection_enabled',ai_detection_enabled,'updated_at',updated_at)
  into v_result from app_private.platform_release_controls where singleton=true;
  insert into public.platform_audit_events(actor_id,event_type,entity_type,summary,details)
  values(v_actor,'platform_release_controls.updated','platform_settings','Platform release controls updated',v_result);
  return v_result;
end;
$$;
revoke all on function app_private.admin_update_release_controls(boolean,boolean) from public,anon,authenticated;
grant execute on function app_private.admin_update_release_controls(boolean,boolean) to authenticated;

create or replace function public.admin_update_release_controls(p_moderation_enabled boolean,p_ai_detection_enabled boolean)
returns jsonb language sql security invoker set search_path=''
as $$ select app_private.admin_update_release_controls(p_moderation_enabled,p_ai_detection_enabled); $$;
revoke all on function public.admin_update_release_controls(boolean,boolean) from public,anon;
grant execute on function public.admin_update_release_controls(boolean,boolean) to authenticated;

-- A creator-owned release is submitted atomically according to the two switches.
create or replace function app_private.submit_track_release(p_track_id uuid)
returns text language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid:=auth.uid(); v_track public.tracks%rowtype;
  v_moderation boolean; v_ai boolean; v_screen_status text; v_target public.track_status;
begin
  if v_actor is null then raise exception 'Sign in is required to submit a release' using errcode='42501'; end if;
  select moderation_enabled,ai_detection_enabled into v_moderation,v_ai
  from app_private.platform_release_controls where singleton=true;
  if v_moderation is null or v_ai is null then raise exception 'Platform release controls are unavailable'; end if;
  select * into v_track from public.tracks where id=p_track_id and creator_id=v_actor for update;
  if not found then raise exception 'This release does not belong to your account'; end if;
  if v_track.status not in ('draft'::public.track_status,'rejected'::public.track_status) then
    raise exception 'Only a draft or rejected release can be submitted';
  end if;
  if v_ai then
    select s.status into v_screen_status from public.track_ai_screenings s where s.track_id=p_track_id;
    if v_screen_status is distinct from 'clear' then
      raise exception 'AI audio screening must complete successfully before submission. Current status: %',
        coalesce(v_screen_status,'not_scanned') using errcode='23514';
    end if;
  end if;
  v_target:=case when v_moderation then 'under_review'::public.track_status else 'published'::public.track_status end;
  update public.tracks set status=v_target,updated_at=pg_catalog.now()
  where id=p_track_id and creator_id=v_actor;
  return v_target::text;
end;
$$;
revoke all on function app_private.submit_track_release(uuid) from public,anon,authenticated;
grant execute on function app_private.submit_track_release(uuid) to authenticated;

create or replace function public.submit_track_release(p_track_id uuid)
returns text language sql security invoker set search_path=''
as $$ select app_private.submit_track_release(p_track_id); $$;
revoke all on function public.submit_track_release(uuid) from public,anon;
grant execute on function public.submit_track_release(uuid) to authenticated;

-- Trigger helper and guards enforce settings even if a client skips the UI.
create or replace function app_private.current_release_controls()
returns jsonb language sql stable security definer set search_path=''
as $$
  select jsonb_build_object('moderation_enabled',c.moderation_enabled,'ai_detection_enabled',c.ai_detection_enabled)
  from app_private.platform_release_controls c where c.singleton=true;
$$;
revoke all on function app_private.current_release_controls() from public,anon,authenticated;
grant execute on function app_private.current_release_controls() to authenticated;

create or replace function public.guard_creator_track_publication()
returns trigger language plpgsql set search_path=''
as $$
declare v_controls jsonb; v_status_transition boolean:=false;
begin
  if auth.uid() is null then return new; end if;
  if tg_op='INSERT' and new.status is distinct from 'draft'::public.track_status then
    raise exception 'New releases must be created as private drafts before using the release submission flow' using errcode='23514';
  end if;
  if new.status<>'published'::public.track_status then return new; end if;
  if tg_op='INSERT' then v_status_transition:=true; else v_status_transition:=old.status is distinct from 'published'::public.track_status; end if;
  if v_status_transition then
    v_controls:=app_private.current_release_controls();
    if coalesce((v_controls->>'moderation_enabled')::boolean,true)
       and not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('moderator'::public.account_role,'admin'::public.account_role)) then
      raise exception 'Tracks can only be published after moderator review while moderation is enabled';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.guard_track_ai_screening()
returns trigger language plpgsql set search_path=''
as $$
declare v_screen_status text; v_controls jsonb;
begin
  v_controls:=app_private.current_release_controls();
  if not coalesce((v_controls->>'ai_detection_enabled')::boolean,true) then return new; end if;
  if tg_op='INSERT' then
    if new.status is distinct from 'draft'::public.track_status then
      raise exception 'New releases must start as private drafts and pass AI screening before submission' using errcode='23514';
    end if;
    return new;
  end if;
  if new.status='under_review'::public.track_status and old.status is distinct from new.status then
    select s.status into v_screen_status from public.track_ai_screenings s where s.track_id=new.id;
    if v_screen_status is distinct from 'clear' then
      raise exception 'AI audio screening must pass before a release can be submitted. Current screening status: %',
        coalesce(v_screen_status,'not_scanned') using errcode='23514';
    end if;
  end if;
  if new.status='published'::public.track_status and old.status is distinct from new.status then
    select s.status into v_screen_status from public.track_ai_screenings s where s.track_id=new.id;
    if v_screen_status is distinct from 'clear' and v_screen_status is distinct from 'legacy_unscanned' then
      raise exception 'This release cannot be published until AI audio screening is clear' using errcode='23514';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tracks_require_ai_screening on public.tracks;
create trigger tracks_require_ai_screening
before insert or update on public.tracks
for each row execute function public.guard_track_ai_screening();
