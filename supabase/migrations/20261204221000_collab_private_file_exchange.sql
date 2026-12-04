-- Private project file exchange for accepted collaboration participants.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('collab-files','collab-files',false,52428800,array[
 'audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/aac','audio/flac',
 'application/pdf','image/jpeg','image/png','image/webp','text/plain','application/zip'
])
on conflict (id) do update set public=false,file_size_limit=52428800,allowed_mime_types=excluded.allowed_mime_types;
create table if not exists public.collab_files (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.collab_projects(id) on delete cascade,
 uploaded_by uuid not null references public.profiles(id) on delete cascade,
 object_path text not null unique,
 file_name text not null check (char_length(file_name) between 1 and 255),
 mime_type text,
 file_size bigint not null check (file_size between 1 and 52428800),
 created_at timestamptz not null default now()
);
create index if not exists collab_files_project_created_idx on public.collab_files(project_id,created_at desc);
alter table public.collab_files enable row level security;
revoke all on public.collab_files from anon,authenticated;
grant select,insert on public.collab_files to authenticated;
drop policy if exists "Participants view collaboration file records" on public.collab_files;
create policy "Participants view collaboration file records" on public.collab_files for select to authenticated using (
 exists (select 1 from public.collab_projects p where p.id=collab_files.project_id
 and (p.owner_id=(select auth.uid()) or exists (select 1 from public.collab_applications a
 where a.project_id=p.id and a.applicant_id=(select auth.uid()) and a.status='accepted')))
);
drop policy if exists "Participants add collaboration file records" on public.collab_files;
create policy "Participants add collaboration file records" on public.collab_files for insert to authenticated with check (
 uploaded_by=(select auth.uid()) and object_path like project_id::text||'/'||(select auth.uid())::text||'/%'
 and exists (select 1 from public.collab_projects p where p.id=collab_files.project_id
 and (p.owner_id=(select auth.uid()) or exists (select 1 from public.collab_applications a
 where a.project_id=p.id and a.applicant_id=(select auth.uid()) and a.status='accepted')))
);
drop policy if exists "Accepted participants upload project files" on storage.objects;
create policy "Accepted participants upload project files" on storage.objects for insert to authenticated with check (
 bucket_id='collab-files' and (storage.foldername(name))[2]=(select auth.uid())::text
 and exists (select 1 from public.collab_projects p where p.id::text=(storage.foldername(name))[1]
 and (p.owner_id=(select auth.uid()) or exists (select 1 from public.collab_applications a
 where a.project_id=p.id and a.applicant_id=(select auth.uid()) and a.status='accepted')))
);
drop policy if exists "Accepted participants read project files" on storage.objects;
create policy "Accepted participants read project files" on storage.objects for select to authenticated using (
 bucket_id='collab-files' and exists (select 1 from public.collab_projects p
 where p.id::text=(storage.foldername(name))[1] and (p.owner_id=(select auth.uid()) or exists (
 select 1 from public.collab_applications a where a.project_id=p.id
 and a.applicant_id=(select auth.uid()) and a.status='accepted')))
);
drop policy if exists "Uploaders delete own project files" on storage.objects;
create policy "Uploaders delete own project files" on storage.objects for delete to authenticated using (
 bucket_id='collab-files' and (storage.foldername(name))[2]=(select auth.uid())::text
);
