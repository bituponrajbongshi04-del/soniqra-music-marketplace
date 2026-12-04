-- Public preview audio and cover art; private masters remain in track-originals.
insert into storage.buckets (id, name, public)
values
  ('track-previews', 'track-previews', true),
  ('track-covers', 'track-covers', true)
on conflict (id) do nothing;

create policy "Creators upload their previews"
on storage.objects for insert to authenticated
with check (bucket_id = 'track-previews' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Creators update their previews"
on storage.objects for update to authenticated
using (bucket_id = 'track-previews' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'track-previews' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Creators delete their previews"
on storage.objects for delete to authenticated
using (bucket_id = 'track-previews' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Public can read track previews"
on storage.objects for select to public
using (bucket_id = 'track-previews');

create policy "Creators upload their covers"
on storage.objects for insert to authenticated
with check (bucket_id = 'track-covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Creators update their covers"
on storage.objects for update to authenticated
using (bucket_id = 'track-covers' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'track-covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Creators delete their covers"
on storage.objects for delete to authenticated
using (bucket_id = 'track-covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Public can read track covers"
on storage.objects for select to public
using (bucket_id = 'track-covers');