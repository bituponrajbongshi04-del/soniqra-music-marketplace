-- Public listener and creator profile foundations.
alter table public.profiles
  add column if not exists show_liked_tracks boolean not null default false,
  add column if not exists show_listening_stats boolean not null default true;

create table if not exists public.profile_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint profile_follows_no_self check (follower_id <> following_id)
);
create index if not exists profile_follows_following_idx on public.profile_follows(following_id);
alter table public.profile_follows enable row level security;
drop policy if exists "Profile follows are publicly readable" on public.profile_follows;
create policy "Profile follows are publicly readable" on public.profile_follows for select using (true);
drop policy if exists "Users follow from their own account" on public.profile_follows;
create policy "Users follow from their own account" on public.profile_follows for insert to authenticated with check (follower_id = (select auth.uid()));
drop policy if exists "Users unfollow from their own account" on public.profile_follows;
create policy "Users unfollow from their own account" on public.profile_follows for delete to authenticated using (follower_id = (select auth.uid()));
grant select on public.profile_follows to anon, authenticated;
grant insert, delete on public.profile_follows to authenticated;

create table if not exists public.track_plays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  track_id uuid not null references public.tracks(id) on delete cascade,
  listened_seconds integer not null default 0 check (listened_seconds >= 0),
  played_at timestamptz not null default now()
);
create index if not exists track_plays_user_idx on public.track_plays(user_id);
create index if not exists track_plays_track_idx on public.track_plays(track_id);
alter table public.track_plays enable row level security;
drop policy if exists "Listeners record their own plays" on public.track_plays;
create policy "Listeners record their own plays" on public.track_plays for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Users can read their own play history" on public.track_plays;
create policy "Users can read their own play history" on public.track_plays for select to authenticated using (user_id = (select auth.uid()));
grant insert, select on public.track_plays to authenticated;
revoke all on public.track_plays from anon;

-- Aggregate-only public stats; never expose another listener's play history.
create or replace function public.get_public_profile_stats(target_user uuid)
returns table(total_plays bigint, songs_listened bigint, liked_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.track_plays p join public.tracks t on t.id = p.track_id where t.creator_id = target_user),
    (select count(*) from public.track_plays p where p.user_id = target_user),
    (select count(*) from public.saved_tracks s where s.user_id = target_user);
$$;
revoke all on function public.get_public_profile_stats(uuid) from public;
grant execute on function public.get_public_profile_stats(uuid) to anon, authenticated;

-- A listener's saved tracks are visible to others only when the profile opts in.
drop policy if exists "Users can view their saved tracks" on public.saved_tracks;
create policy "Users can view their saved tracks"
  on public.saved_tracks for select to anon, authenticated
  using (
    (select auth.uid()) = user_id
    or exists (select 1 from public.profiles p where p.id = user_id and p.show_liked_tracks = true)
  );
