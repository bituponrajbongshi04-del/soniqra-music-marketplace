-- Per-creator moderation override.
-- NULL inherits the platform-wide Human moderation switch.
-- TRUE requires review; FALSE allows direct publishing (AI checks remain independently controlled).

alter table public.profiles add column if not exists moderation_override boolean default null;

create or replace function app_private.admin_set_creator_moderation(p_user_id uuid,p_enabled boolean)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_actor uuid:=auth.uid(); v_role public.account_role; v_old boolean; v_result jsonb;
begin
 if v_actor is null or not exists(select 1 from public.profiles p where p.id=v_actor and p.role='admin'::public.account_role) then
  raise exception 'Only the primary administrator can change creator moderation settings' using errcode='42501';
 end if;
 if p_user_id is null or p_enabled is null then raise exception 'A creator and moderation setting are required'; end if;
 select role,moderation_override into v_role,v_old from public.profiles where id=p_user_id for update;
 if not found then raise exception 'Creator account not found'; end if;
 if v_role<>'creator'::public.account_role then raise exception 'Per-creator moderation settings are only available for creator accounts'; end if;
 update public.profiles set moderation_override=p_enabled,updated_at=pg_catalog.now() where id=p_user_id;
 insert into public.platform_audit_events(actor_id,event_type,entity_type,entity_id,summary,details)
 values(v_actor,'creator_moderation.updated','profile',p_user_id,case when p_enabled then 'Creator moderation enabled' else 'Creator moderation bypass enabled' end,jsonb_build_object('previous_override',v_old,'moderation_override',p_enabled));
 select jsonb_build_object('user_id',id,'moderation_override',moderation_override) into v_result from public.profiles where id=p_user_id;
 return v_result;
end; $function$;

create or replace function public.admin_set_creator_moderation(p_user_id uuid,p_enabled boolean)
returns jsonb language sql set search_path=''
as $function$ select app_private.admin_set_creator_moderation(p_user_id,p_enabled); $function$;
revoke all on function app_private.admin_set_creator_moderation(uuid,boolean) from public,anon;
grant execute on function app_private.admin_set_creator_moderation(uuid,boolean) to authenticated;
revoke all on function public.admin_set_creator_moderation(uuid,boolean) from public,anon;
grant execute on function public.admin_set_creator_moderation(uuid,boolean) to authenticated;

create or replace function app_private.submit_track_release(p_track_id uuid)
returns text language plpgsql security definer set search_path=''
as $function$
declare v_actor uuid:=auth.uid(); v_track public.tracks%rowtype; v_moderation boolean; v_ai boolean; v_creator_override boolean; v_screen_status text; v_target public.track_status;
begin
 if v_actor is null then raise exception 'Sign in is required to submit a release' using errcode='42501'; end if;
 if not exists(select 1 from public.profiles p where p.id=v_actor and p.role='creator'::public.account_role and p.account_status='active') then raise exception 'An active creator account is required to submit releases' using errcode='42501'; end if;
 select moderation_enabled,ai_detection_enabled into v_moderation,v_ai from app_private.platform_release_controls where singleton=true;
 if v_moderation is null or v_ai is null then raise exception 'Platform release controls are unavailable'; end if;
 select moderation_override into v_creator_override from public.profiles where id=v_actor;
 select * into v_track from public.tracks where id=p_track_id and creator_id=v_actor for update;
 if not found then raise exception 'This release does not belong to your account'; end if;
 if v_track.status not in ('draft'::public.track_status,'rejected'::public.track_status) then raise exception 'Only a draft or rejected release can be submitted'; end if;
 if v_ai then
  select s.status into v_screen_status from public.track_ai_screenings s where s.track_id=p_track_id;
  if v_screen_status is distinct from 'clear' then raise exception 'AI audio screening must complete successfully before submission. Current status: %',coalesce(v_screen_status,'not_scanned') using errcode='23514'; end if;
 end if;
 v_target:=case when coalesce(v_creator_override,v_moderation) then 'under_review'::public.track_status else 'published'::public.track_status end;
 update public.tracks set status=v_target,updated_at=pg_catalog.now() where id=p_track_id and creator_id=v_actor;
 return v_target::text;
end; $function$;
revoke all on function app_private.submit_track_release(uuid) from public,anon;
grant execute on function app_private.submit_track_release(uuid) to authenticated;
