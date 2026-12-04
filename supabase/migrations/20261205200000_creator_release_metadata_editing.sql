-- Allow creators to edit only safe release metadata and artwork.
-- Existing RLS policy restricts updates to the creator's own tracks.
revoke update on table public.tracks from authenticated;
grant update (title, description, genre, bpm, musical_key, cover_path, status)
on table public.tracks to authenticated;

-- Immutable, metadata-only release revision history. The trigger owns inserts.
create schema if not exists private;
create table public.track_metadata_revisions (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  revision_number integer not null check (revision_number > 0),
  changed_by uuid references auth.users(id) on delete set null,
  old_metadata jsonb not null,
  new_metadata jsonb not null,
  created_at timestamptz not null default now(),
  unique (track_id, revision_number)
);
create index track_metadata_revisions_creator_created_idx on public.track_metadata_revisions (creator_id, created_at desc);
create index track_metadata_revisions_track_revision_idx on public.track_metadata_revisions (track_id, revision_number desc);
alter table public.track_metadata_revisions enable row level security;
revoke all on public.track_metadata_revisions from anon, authenticated;
grant select on public.track_metadata_revisions to authenticated;
create policy "Owners and staff read release history"
on public.track_metadata_revisions for select to authenticated
using (
  creator_id = (select auth.uid())
  or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin'::public.account_role, 'moderator'::public.account_role))
);
create or replace function private.capture_track_metadata_revision()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare old_data jsonb; new_data jsonb; next_revision integer;
begin
  old_data := jsonb_build_object('title', old.title, 'description', old.description, 'genre', old.genre, 'bpm', old.bpm, 'musical_key', old.musical_key, 'cover_path', old.cover_path, 'status', old.status::text);
  new_data := jsonb_build_object('title', new.title, 'description', new.description, 'genre', new.genre, 'bpm', new.bpm, 'musical_key', new.musical_key, 'cover_path', new.cover_path, 'status', new.status::text);
  if old_data is distinct from new_data then
    select coalesce(max(r.revision_number), 0) + 1 into next_revision from public.track_metadata_revisions r where r.track_id = old.id;
    insert into public.track_metadata_revisions(track_id, creator_id, revision_number, changed_by, old_metadata, new_metadata)
    values (old.id, old.creator_id, next_revision, auth.uid(), old_data, new_data);
  end if;
  return new;
end;
$$;
revoke all on function private.capture_track_metadata_revision() from public, anon, authenticated;
create trigger capture_track_metadata_revision
after update of title, description, genre, bpm, musical_key, cover_path, status on public.tracks
for each row execute function private.capture_track_metadata_revision();
