-- Sync trusted OAuth profile metadata to the user's public profile.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare base_name text; chosen_username text; profile_image text;
begin
  chosen_username := lower(coalesce(new.raw_user_meta_data ->> 'username',''));
  if chosen_username !~ '^[a-z0-9_]{3,24}$' then
    base_name := left(regexp_replace(lower(coalesce(new.raw_user_meta_data ->> 'display_name',new.raw_user_meta_data ->> 'full_name',split_part(coalesce(new.email,''),'@',1),'listener')),'[^a-z0-9_]+','_','g'),18);
    if length(base_name)<3 then base_name := 'user'; end if;
    chosen_username := base_name || '_' || substr(replace(new.id::text,'-',''),1,5);
  end if;
  profile_image := coalesce(new.raw_user_meta_data ->> 'avatar_url',new.raw_user_meta_data ->> 'picture');
  if profile_image !~ '^https://[^[:space:]]+$' then profile_image := null; end if;
  insert into public.profiles(id,display_name,username,avatar_url)
  values(new.id,coalesce(new.raw_user_meta_data ->> 'display_name',new.raw_user_meta_data ->> 'full_name',split_part(coalesce(new.email,''),'@',1),'New listener'),chosen_username,profile_image)
  on conflict(id) do nothing;
  return new;
end;
$function$;

create or replace function public.sync_oauth_profile_metadata()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare profile_image text; display_name_value text;
begin
  profile_image := coalesce(new.raw_user_meta_data ->> 'avatar_url',new.raw_user_meta_data ->> 'picture');
  if profile_image !~ '^https://[^[:space:]]+$' then profile_image := null; end if;
  display_name_value := coalesce(new.raw_user_meta_data ->> 'display_name',new.raw_user_meta_data ->> 'full_name');
  update public.profiles
  set avatar_url = case when (avatar_url is null or avatar_url = '') and profile_image is not null then profile_image else avatar_url end,
      display_name = case when (display_name is null or display_name = '') and display_name_value is not null then display_name_value else display_name end,
      updated_at = now()
  where id = new.id;
  return new;
end;
$function$;

drop trigger if exists on_auth_user_metadata_updated on auth.users;
create trigger on_auth_user_metadata_updated after update of raw_user_meta_data on auth.users
for each row when (old.raw_user_meta_data is distinct from new.raw_user_meta_data)
execute function public.sync_oauth_profile_metadata();

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.sync_oauth_profile_metadata() from public, anon, authenticated;
