-- Reconcile all creator media buckets and their upload policies.
insert into storage.buckets (id, name, public, file_size_limit)
values
  ('track-previews', 'track-previews', true, 31457280),
  ('track-covers', 'track-covers', true, 10485760),
  ('track-originals', 'track-originals', false, 52428800)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;

drop policy if exists "Creators upload their previews" on storage.objects;
create policy "Creators upload their previews"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'track-previews'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Creators update their previews" on storage.objects;
create policy "Creators update their previews"
on storage.objects for update to authenticated
using (
  bucket_id = 'track-previews'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'track-previews'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Creators delete their previews" on storage.objects;
create policy "Creators delete their previews"
on storage.objects for delete to authenticated
using (
  bucket_id = 'track-previews'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Public can read track previews" on storage.objects;
create policy "Public can read track previews"
on storage.objects for select to public
using (bucket_id = 'track-previews');

drop policy if exists "Creators upload their covers" on storage.objects;
create policy "Creators upload their covers"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'track-covers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Creators update their covers" on storage.objects;
create policy "Creators update their covers"
on storage.objects for update to authenticated
using (
  bucket_id = 'track-covers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'track-covers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Creators delete their covers" on storage.objects;
create policy "Creators delete their covers"
on storage.objects for delete to authenticated
using (
  bucket_id = 'track-covers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Public can read track covers" on storage.objects;
create policy "Public can read track covers"
on storage.objects for select to public
using (bucket_id = 'track-covers');