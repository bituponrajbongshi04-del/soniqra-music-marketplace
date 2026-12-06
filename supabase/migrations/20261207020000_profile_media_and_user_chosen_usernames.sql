-- Public profile media uploads and stable user-chosen usernames.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-media','profile-media',true,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true, file_size_limit=10485760, allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Profile owners upload their own media" on storage.objects;
create policy "Profile owners upload their own media" on storage.objects
for insert to authenticated
with check (bucket_id='profile-media' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Profile owners update their own media" on storage.objects;
create policy "Profile owners update their own media" on storage.objects
for update to authenticated
using (bucket_id='profile-media' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='profile-media' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Profile owners delete their own media" on storage.objects;
create policy "Profile owners delete their own media" on storage.objects
for delete to authenticated
using (bucket_id='profile-media' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Profile media is publicly readable" on storage.objects;
create policy "Profile media is publicly readable" on storage.objects
for select to public using (bucket_id='profile-media');

-- Honour a username explicitly chosen during signup. Existing accounts and older
-- signup clients retain the previous deterministic fallback until they choose one.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_name text;
  chosen_username text;
begin
  chosen_username := lower(coalesce(new.raw_user_meta_data ->> 'username',''));
  if chosen_username !~ '^[a-z0-9_]{3,24}$' then
    base_name := left(regexp_replace(lower(coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email,'@',1),'listener')),'[^a-z0-9_]+','_','g'),18);
    if length(base_name)<3 then base_name := 'user'; end if;
    chosen_username := base_name || '_' || substr(replace(new.id::text,'-',''),1,5);
  end if;
  insert into public.profiles(id,display_name,username)
  values(new.id,coalesce(new.raw_user_meta_data ->> 'display_name',split_part(new.email,'@',1),'New listener'),chosen_username)
  on conflict(id) do nothing;
  return new;
end;
$$;
