-- Creator removals are reversible archives so issued licenses, purchases and challenge records remain auditable.
alter table public.tracks
  add column if not exists archived_at timestamptz null;

create index if not exists tracks_creator_active_idx
  on public.tracks (creator_id, created_at desc)
  where archived_at is null;
