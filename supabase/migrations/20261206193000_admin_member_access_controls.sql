-- Admin-only member access controls and direct-publish guard
-- Account data is preserved; termination revokes access rather than deleting records.

alter table public.profiles
  add column if not exists account_status text not null default 'active',
  add column if not exists account_status_reason text,
  add column if not exists account_status_updated_at timestamptz;
alter table public.profiles drop constraint if exists profiles_account_status_check;
alter table public.profiles add constraint profiles_account_status_check check (account_status in ('active','held','terminated'));

create or replace function public.prevent_profile_role_escalation()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare is_self_creator_upgrade boolean; is_admin_actor boolean;
begin
 is_admin_actor:=exists(select 1 from public.profiles actor where actor.id=auth.uid() and actor.role='admin'::public.account_role);
 if new.role is distinct from old.role then
  is_self_creator_upgrade:=auth.uid()=old.id and old.role='listener'::public.account_role and new.role='creator'::public.account_role and new.creator_type in ('artist','producer');
  if auth.uid() is not null and not is_self_creator_upgrade and not is_admin_actor then raise exception 'Only an administrator can assign privileged account roles' using errcode='42501'; end if;
 end if;
 if new.is_verified is distinct from old.is_verified and auth.uid() is not null and not is_admin_actor then raise exception 'Only a platform administrator can verify creators' using errcode='42501'; end if;
 if (new.account_status is distinct from old.account_status or new.account_status_reason is distinct from old.account_status_reason or new.account_status_updated_at is distinct from old.account_status_updated_at) and auth.uid() is not null and not is_admin_actor then raise exception 'Only a platform administrator can change account access' using errcode='42501'; end if;
 return new;
end; $function$;

create or replace function app_private.admin_set_member_access(p_user_id uuid,p_status text,p_reason text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_actor uuid:=auth.uid(); v_role public.account_role; v_old_status text; v_result jsonb;
begin
 if v_actor is null or not exists(select 1 from public.profiles p where p.id=v_actor and p.role='admin'::public.account_role) then raise exception 'Only the primary administrator can manage account access' using errcode='42501'; end if;
 if p_user_id is null or p_status not in ('active','held','terminated') then raise exception 'A valid member and account status are required'; end if;
 if p_user_id=v_actor then raise exception 'You cannot suspend or terminate your own administrator account'; end if;
 select role,account_status into v_role,v_old_status from public.profiles where id=p_user_id for update;
 if not found then raise exception 'Member account was not found'; end if;
 if v_role='admin'::public.account_role then raise exception 'Administrator accounts are protected from member access actions'; end if;
 update public.profiles set account_status=p_status,account_status_reason=case when p_status='active' then null else nullif(left(coalesce(p_reason,''),500),'') end,account_status_updated_at=pg_catalog.now(),updated_at=pg_catalog.now() where id=p_user_id;
 update auth.users set banned_until=case when p_status='active' then null else pg_catalog.now()+interval '100 years' end,updated_at=pg_catalog.now() where id=p_user_id;
 insert into public.platform_audit_events(actor_id,event_type,entity_type,entity_id,summary,details)
 values(v_actor,'member_access.'||p_status,'profile',p_user_id::text,case p_status when 'active' then 'Member account access restored' when 'held' then 'Member account placed on hold' else 'Member account access terminated' end,jsonb_build_object('previous_status',v_old_status,'new_status',p_status,'reason',nullif(left(coalesce(p_reason,''),500),'')));
 select jsonb_build_object('user_id',p_user_id,'account_status',account_status,'account_status_reason',account_status_reason,'account_status_updated_at',account_status_updated_at) into v_result from public.profiles where id=p_user_id;
 return v_result;
end; $function$;

create or replace function public.admin_set_member_access(p_user_id uuid,p_status text,p_reason text default null)
returns jsonb language sql set search_path = ''
as $function$ select app_private.admin_set_member_access(p_user_id,p_status,p_reason); $function$;
revoke all on function app_private.admin_set_member_access(uuid,text,text) from public,anon;
grant execute on function app_private.admin_set_member_access(uuid,text,text) to authenticated;
revoke all on function public.admin_set_member_access(uuid,text,text) from public,anon;
grant execute on function public.admin_set_member_access(uuid,text,text) to authenticated;

drop policy if exists "Creators insert their own tracks" on public.tracks;
create policy "Creators insert their own tracks" on public.tracks for insert to authenticated
with check (creator_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='creator'::public.account_role and p.account_status='active'));

drop policy if exists "Creators upload their covers" on storage.objects;
create policy "Creators upload their covers" on storage.objects for insert to authenticated
with check (bucket_id='track-covers' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='creator'::public.account_role and p.account_status='active'));
drop policy if exists "Creators upload their previews" on storage.objects;
create policy "Creators upload their previews" on storage.objects for insert to authenticated
with check (bucket_id='track-previews' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='creator'::public.account_role and p.account_status='active'));
drop policy if exists "Creators upload originals into their own folder" on storage.objects;
create policy "Creators upload originals into their own folder" on storage.objects for insert to authenticated
with check (bucket_id='track-originals' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='creator'::public.account_role and p.account_status='active'));

create or replace function app_private.submit_track_release(p_track_id uuid)
returns text language plpgsql security definer set search_path = ''
as $function$
declare v_actor uuid:=auth.uid(); v_track public.tracks%rowtype; v_moderation boolean; v_ai boolean; v_screen_status text; v_target public.track_status;
begin
 if v_actor is null then raise exception 'Sign in is required to submit a release' using errcode='42501'; end if;
 if not exists(select 1 from public.profiles p where p.id=v_actor and p.role='creator'::public.account_role and p.account_status='active') then raise exception 'An active creator account is required to submit releases' using errcode='42501'; end if;
 select moderation_enabled,ai_detection_enabled into v_moderation,v_ai from app_private.platform_release_controls where singleton=true;
 if v_moderation is null or v_ai is null then raise exception 'Platform release controls are unavailable'; end if;
 select * into v_track from public.tracks where id=p_track_id and creator_id=v_actor for update;
 if not found then raise exception 'This release does not belong to your account'; end if;
 if v_track.status not in ('draft'::public.track_status,'rejected'::public.track_status) then raise exception 'Only a draft or rejected release can be submitted'; end if;
 if v_ai then select s.status into v_screen_status from public.track_ai_screenings s where s.track_id=p_track_id; if v_screen_status is distinct from 'clear' then raise exception 'AI audio screening must complete successfully before submission. Current status: %',coalesce(v_screen_status,'not_scanned') using errcode='23514'; end if; end if;
 v_target:=case when v_moderation then 'under_review'::public.track_status else 'published'::public.track_status end;
 update public.tracks set status=v_target,updated_at=pg_catalog.now() where id=p_track_id and creator_id=v_actor;
 return v_target::text;
end; $function$;
revoke all on function app_private.submit_track_release(uuid) from public,anon;
grant execute on function app_private.submit_track_release(uuid) to authenticated;
