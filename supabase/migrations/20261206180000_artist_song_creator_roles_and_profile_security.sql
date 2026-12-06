-- SONIQRA creator identity, artist releases, and role hardening.
alter table public.profiles
  add column if not exists creator_type text,
  add column if not exists banner_url text,
  add column if not exists social_links jsonb not null default '{}'::jsonb;
alter table public.profiles drop constraint if exists profiles_creator_type_check;
alter table public.profiles add constraint profiles_creator_type_check check (creator_type is null or creator_type in ('artist','producer'));
update public.profiles set creator_type='producer' where role='creator' and creator_type is null;
update public.profiles p set creator_type=case when u.raw_user_meta_data ->> 'requested_creator_type'='artist' then 'artist' else 'producer' end from auth.users u where u.id=p.id and p.role='creator';
alter table public.tracks add column if not exists release_type text not null default 'beat';
alter table public.tracks drop constraint if exists tracks_release_type_check;
alter table public.tracks add constraint tracks_release_type_check check (release_type in ('beat','song'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare requested_role text; requested_creator_type text; base_name text; generated_username text;
begin
  requested_role:=coalesce(new.raw_user_meta_data ->> 'requested_role','listener');
  if requested_role not in ('creator','listener') then requested_role:='listener'; end if;
  requested_creator_type:=coalesce(new.raw_user_meta_data ->> 'requested_creator_type','producer');
  if requested_creator_type not in ('artist','producer') then requested_creator_type:='producer'; end if;
  base_name:=left(regexp_replace(lower(coalesce(new.raw_user_meta_data ->> 'username',new.raw_user_meta_data ->> 'display_name',split_part(new.email,'@',1),'listener')),'[^a-z0-9_]+','_','g'),18);
  if length(base_name)<3 then base_name:='user'; end if;
  generated_username:=base_name||'_'||substr(replace(new.id::text,'-',''),1,5);
  insert into public.profiles(id,display_name,username,role,creator_type)
  values(new.id,coalesce(new.raw_user_meta_data ->> 'display_name',split_part(new.email,'@',1),'New listener'),generated_username,requested_role::public.account_role,case when requested_role='creator' then requested_creator_type else null end)
  on conflict(id) do nothing;
  return new;
end;
$function$;

update public.profiles p set role='creator'::public.account_role,creator_type=case when u.raw_user_meta_data ->> 'requested_creator_type'='artist' then 'artist' else 'producer' end,updated_at=now()
from auth.users u where u.id=p.id and u.raw_user_meta_data ->> 'requested_role'='creator' and p.role='listener';

create or replace function public.prevent_profile_role_escalation()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare is_self_creator_upgrade boolean; is_admin_actor boolean;
begin
 if new.role is distinct from old.role then
  is_self_creator_upgrade:=auth.uid()=old.id and old.role='listener'::public.account_role and new.role='creator'::public.account_role and new.creator_type in ('artist','producer');
  is_admin_actor:=exists(select 1 from public.profiles actor where actor.id=auth.uid() and actor.role='admin'::public.account_role);
  if auth.uid() is not null and not is_self_creator_upgrade and not is_admin_actor then
   raise exception 'Only an administrator can assign privileged account roles' using errcode='42501';
  end if;
 end if;
 return new;
end;
$function$;
revoke all on function public.prevent_profile_role_escalation() from public,anon,authenticated;
drop trigger if exists profiles_prevent_role_escalation on public.profiles;
create trigger profiles_prevent_role_escalation before update of role on public.profiles for each row execute function public.prevent_profile_role_escalation();

drop policy if exists "Creators insert their own tracks" on public.tracks;
create policy "Creators insert their own tracks" on public.tracks for insert to authenticated with check (
 creator_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='creator'::public.account_role)
);

drop policy if exists "Creators upload their covers" on storage.objects;
create policy "Creators upload their covers" on storage.objects for insert to authenticated with check (
 bucket_id='track-covers' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='creator'::public.account_role)
);
drop policy if exists "Creators upload their previews" on storage.objects;
create policy "Creators upload their previews" on storage.objects for insert to authenticated with check (
 bucket_id='track-previews' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='creator'::public.account_role)
);
drop policy if exists "Creators upload originals into their own folder" on storage.objects;
create policy "Creators upload originals into their own folder" on storage.objects for insert to authenticated with check (
 bucket_id='track-originals' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='creator'::public.account_role)
);

create or replace function app_private.submit_track_release(p_track_id uuid)
returns text language plpgsql security definer set search_path=''
as $function$
declare v_actor uuid:=auth.uid(); v_track public.tracks%rowtype; v_moderation boolean; v_ai boolean; v_screen_status text; v_target public.track_status;
begin
 if v_actor is null then raise exception 'Sign in is required to submit a release' using errcode='42501'; end if;
 if not exists(select 1 from public.profiles p where p.id=v_actor and p.role='creator'::public.account_role) then raise exception 'A creator account is required to submit releases' using errcode='42501'; end if;
 select moderation_enabled,ai_detection_enabled into v_moderation,v_ai from app_private.platform_release_controls where singleton=true;
 if v_moderation is null or v_ai is null then raise exception 'Platform release controls are unavailable'; end if;
 select * into v_track from public.tracks where id=p_track_id and creator_id=v_actor for update;
 if not found then raise exception 'This release does not belong to your account'; end if;
 if v_track.status not in ('draft'::public.track_status,'rejected'::public.track_status) then raise exception 'Only a draft or rejected release can be submitted'; end if;
 if v_ai then
  select s.status into v_screen_status from public.track_ai_screenings s where s.track_id=p_track_id;
  if v_screen_status is distinct from 'clear' then raise exception 'AI audio screening must complete successfully before submission. Current status: %',coalesce(v_screen_status,'not_scanned') using errcode='23514'; end if;
 end if;
 v_target:=case when v_moderation then 'under_review'::public.track_status else 'published'::public.track_status end;
 update public.tracks set status=v_target,updated_at=pg_catalog.now() where id=p_track_id and creator_id=v_actor;
 return v_target::text;
end;
$function$;
revoke all on function app_private.submit_track_release(uuid) from public,anon;

-- Public profiles are readable; signed-in users can update their own profile through RLS.
grant select on public.profiles to anon, authenticated;
grant update on public.profiles to authenticated;
revoke insert, delete on public.profiles from anon, authenticated;

-- Respect profile visibility preferences at the database layer, not only in the UI.
drop policy if exists "Users can view their saved tracks" on public.saved_tracks;
drop policy if exists "Owners and opted-in profiles can show liked tracks" on public.saved_tracks;
create policy "Owners and opted-in profiles can show liked tracks"
  on public.saved_tracks for select to anon, authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.profiles p
      where p.id = saved_tracks.user_id and p.show_liked_tracks = true
    )
  );

drop policy if exists "Public profile aggregate stats are readable" on public.profile_public_stats;
drop policy if exists "Visible profile aggregate stats are readable" on public.profile_public_stats;
create policy "Visible profile aggregate stats are readable"
  on public.profile_public_stats for select to anon, authenticated
  using (
    profile_id = (select auth.uid())
    or exists (
      select 1 from public.profiles p
      where p.id = profile_public_stats.profile_id and p.show_listening_stats = true
    )
  );
grant select on public.saved_tracks to anon, authenticated;
grant select on public.profile_public_stats to anon, authenticated;

alter table public.profiles add column if not exists is_verified boolean not null default false;

create or replace function public.prevent_profile_role_escalation()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare is_self_creator_upgrade boolean; is_admin_actor boolean;
begin
 is_admin_actor:=exists(select 1 from public.profiles actor where actor.id=auth.uid() and actor.role='admin'::public.account_role);
 if new.role is distinct from old.role then
  is_self_creator_upgrade:=auth.uid()=old.id and old.role='listener'::public.account_role and new.role='creator'::public.account_role and new.creator_type in ('artist','producer');
  if auth.uid() is not null and not is_self_creator_upgrade and not is_admin_actor then
   raise exception 'Only an administrator can assign privileged account roles' using errcode='42501';
  end if;
 end if;
 if new.is_verified is distinct from old.is_verified and auth.uid() is not null and not is_admin_actor then
  raise exception 'Only a platform administrator can verify creators' using errcode='42501';
 end if;
 return new;
end;
$function$;

create or replace function app_private.admin_set_member_verified(p_user_id uuid,p_is_verified boolean)
returns void language plpgsql security definer set search_path=''
as $function$
declare v_actor uuid:=auth.uid(); v_actor_role public.account_role; v_target_role public.account_role;
begin
 if v_actor is null then raise exception 'Authentication required'; end if;
 select role into v_actor_role from public.profiles where id=v_actor;
 if v_actor_role is distinct from 'admin'::public.account_role then raise exception 'Only the primary administrator can verify creators'; end if;
 if p_user_id is null or p_is_verified is null then raise exception 'A creator and verification status are required'; end if;
 select role into v_target_role from public.profiles where id=p_user_id for update;
 if not found then raise exception 'Member account was not found'; end if;
 if v_target_role is distinct from 'creator'::public.account_role then raise exception 'Only creator accounts can be verified'; end if;
 update public.profiles set is_verified=p_is_verified,updated_at=now() where id=p_user_id;
end;
$function$;
revoke all on function app_private.admin_set_member_verified(uuid,boolean) from public,anon;
grant execute on function app_private.admin_set_member_verified(uuid,boolean) to authenticated;

create or replace function public.admin_set_member_verified(p_user_id uuid,p_is_verified boolean)
returns void language sql set search_path=''
as $function$ select app_private.admin_set_member_verified(p_user_id,p_is_verified); $function$;
revoke all on function public.admin_set_member_verified(uuid,boolean) from public,anon;
grant execute on function public.admin_set_member_verified(uuid,boolean) to authenticated;

revoke all on function public.handle_new_user() from public, anon, authenticated;
