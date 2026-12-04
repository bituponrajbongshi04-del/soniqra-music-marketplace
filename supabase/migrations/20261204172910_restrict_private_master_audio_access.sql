-- Restrict access to private master audio to authenticated owners only.
update storage.buckets set public = false, file_size_limit = 52428800 where id = 'track-originals';

drop policy if exists "Creators upload originals into their own folder" on storage.objects;
create policy "Creators upload originals into their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'track-originals'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Creators read their own originals" on storage.objects;
create policy "Creators read their own originals"
on storage.objects for select to authenticated
using (
  bucket_id = 'track-originals'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Creators delete their own originals" on storage.objects;
create policy "Creators delete their own originals"
on storage.objects for delete to authenticated
using (
  bucket_id = 'track-originals'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);