-- Preserve every collaboration file revision and serialize version numbering per file family.
alter table public.collab_files
  add column if not exists revision_group_id uuid not null default gen_random_uuid(),
  add column if not exists revision_number integer not null default 1,
  add column if not exists revision_notes text;

alter table public.collab_files
  drop constraint if exists collab_files_revision_number_check;
alter table public.collab_files
  add constraint collab_files_revision_number_check check (revision_number > 0);
alter table public.collab_files
  drop constraint if exists collab_files_revision_notes_check;
alter table public.collab_files
  add constraint collab_files_revision_notes_check check (revision_notes is null or char_length(revision_notes) <= 500);
create unique index if not exists collab_files_revision_unique_idx
  on public.collab_files(revision_group_id, revision_number);
create index if not exists collab_files_revision_group_idx
  on public.collab_files(project_id, revision_group_id, revision_number desc);

create or replace function public.assign_collab_file_revision()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  next_revision integer;
  existing_project uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.revision_group_id::text, 0));
  select project_id into existing_project
  from public.collab_files
  where revision_group_id = new.revision_group_id
  order by revision_number desc
  limit 1;
  if existing_project is not null and existing_project <> new.project_id then
    raise exception 'Revision group cannot span projects';
  end if;
  select coalesce(max(revision_number), 0) + 1 into next_revision
  from public.collab_files
  where revision_group_id = new.revision_group_id;
  new.revision_number := next_revision;
  return new;
end;
$$;
revoke all on function public.assign_collab_file_revision() from public, anon, authenticated;
drop trigger if exists assign_collab_file_revision on public.collab_files;
create trigger assign_collab_file_revision
before insert on public.collab_files
for each row execute function public.assign_collab_file_revision();
