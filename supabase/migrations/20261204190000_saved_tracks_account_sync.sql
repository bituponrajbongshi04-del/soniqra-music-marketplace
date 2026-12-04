create table if not exists public.saved_tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint saved_tracks_user_track_unique unique (user_id, track_id)
);

create index if not exists saved_tracks_user_created_idx
  on public.saved_tracks (user_id, created_at desc);

alter table public.saved_tracks enable row level security;

drop policy if exists "Users can view their saved tracks" on public.saved_tracks;
create policy "Users can view their saved tracks"
  on public.saved_tracks for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can save their own tracks" on public.saved_tracks;
create policy "Users can save their own tracks"
  on public.saved_tracks for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can remove their own saved tracks" on public.saved_tracks;
create policy "Users can remove their own saved tracks"
  on public.saved_tracks for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, delete on public.saved_tracks to authenticated;
revoke all on public.saved_tracks from anon;
