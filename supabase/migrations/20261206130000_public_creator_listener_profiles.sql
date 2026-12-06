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

-- Public aggregate counters are stored separately so raw listening history stays private.
create table if not exists public.profile_public_stats (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  creator_plays bigint not null default 0,
  listener_plays bigint not null default 0,
  liked_count bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.profile_public_stats enable row level security;
drop policy if exists "Public profile aggregate stats are readable" on public.profile_public_stats;
create policy "Public profile aggregate stats are readable"
  on public.profile_public_stats for select to anon, authenticated using (true);
grant select on public.profile_public_stats to anon, authenticated;
revoke insert, update, delete on public.profile_public_stats from anon, authenticated;

create or replace function public.initialize_profile_public_stats()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profile_public_stats(profile_id) values (new.id)
  on conflict (profile_id) do nothing;
  return new;
end;
$$;
create or replace function public.record_public_profile_play()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare creator uuid;
begin
  select t.creator_id into creator from public.tracks t where t.id = new.track_id;
  if creator is not null then
    insert into public.profile_public_stats(profile_id, creator_plays)
    values (creator, 1)
    on conflict (profile_id) do update
      set creator_plays = public.profile_public_stats.creator_plays + 1,
          updated_at = now();
  end if;
  if new.user_id is not null then
    insert into public.profile_public_stats(profile_id, listener_plays)
    values (new.user_id, 1)
    on conflict (profile_id) do update
      set listener_plays = public.profile_public_stats.listener_plays + 1,
          updated_at = now();
  end if;
  return new;
end;
$$;
create or replace function public.refresh_public_profile_likes()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare target uuid;
begin
  if tg_op = 'DELETE' then target := old.user_id; else target := new.user_id; end if;
  insert into public.profile_public_stats(profile_id, liked_count)
  values (target, (select count(*) from public.saved_tracks s where s.user_id = target))
  on conflict (profile_id) do update
    set liked_count = excluded.liked_count, updated_at = now();
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists profiles_initialize_public_stats on public.profiles;
create trigger profiles_initialize_public_stats after insert on public.profiles
for each row execute function public.initialize_profile_public_stats();
drop trigger if exists track_plays_update_public_stats on public.track_plays;
create trigger track_plays_update_public_stats after insert on public.track_plays
for each row execute function public.record_public_profile_play();
drop trigger if exists saved_tracks_update_public_stats on public.saved_tracks;
create trigger saved_tracks_update_public_stats after insert or delete on public.saved_tracks
for each row execute function public.refresh_public_profile_likes();

insert into public.profile_public_stats(profile_id, creator_plays, listener_plays, liked_count)
select p.id,
  (select count(*) from public.track_plays tp join public.tracks t on t.id = tp.track_id where t.creator_id = p.id),
  (select count(*) from public.track_plays tp where tp.user_id = p.id),
  (select count(*) from public.saved_tracks st where st.user_id = p.id)
from public.profiles p
on conflict (profile_id) do update set
  creator_plays = excluded.creator_plays,
  listener_plays = excluded.listener_plays,
  liked_count = excluded.liked_count,
  updated_at = now();

revoke all on function public.initialize_profile_public_stats() from public, anon, authenticated;
revoke all on function public.record_public_profile_play() from public, anon, authenticated;
revoke all on function public.refresh_public_profile_likes() from public, anon, authenticated;
