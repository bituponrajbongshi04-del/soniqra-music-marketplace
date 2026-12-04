-- Opt-in creator discovery cards. Public visibility is explicit and hides account contact data.
create table if not exists public.creator_discovery_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  headline text not null default '' check (char_length(headline) <= 120),
  about text not null default '' check (char_length(about) <= 700),
  creator_roles text[] not null default '{}'::text[],
  genres text[] not null default '{}'::text[],
  languages text[] not null default '{}'::text[],
  skills text[] not null default '{}'::text[],
  availability text not null default 'open' check (availability in ('open','selective','unavailable')),
  collaboration_mode text not null default 'remote' check (collaboration_mode in ('remote','local','either')),
  region text not null default '' check (char_length(region) <= 80),
  is_discoverable boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint creator_discovery_roles_allowed check (creator_roles <@ array['Producer','Vocalist','Rapper','Singer','Songwriter','Mixing engineer','Mastering engineer','Instrumentalist','Composer','Sound designer']::text[]),
  constraint creator_discovery_genres_allowed check (genres <@ array['Hip-hop','Trap','R&B','Drill','Afro','Pop','Electronic','Lo-fi','Rock','Acoustic','Other']::text[]),
  constraint creator_discovery_languages_allowed check (languages <@ array['English','Hindi','Assamese','Bengali','Punjabi','Tamil','Telugu','Marathi','Other']::text[])
);
create index if not exists creator_discovery_public_idx on public.creator_discovery_profiles(availability, updated_at desc) where is_discoverable = true;
alter table public.creator_discovery_profiles enable row level security;
revoke all on public.creator_discovery_profiles from anon, authenticated;
grant select on public.creator_discovery_profiles to anon, authenticated;
grant insert, update, delete on public.creator_discovery_profiles to authenticated;
drop policy if exists "Discoverable creator cards are public" on public.creator_discovery_profiles;
create policy "Discoverable creator cards are public" on public.creator_discovery_profiles for select to anon, authenticated using (is_discoverable = true or user_id = (select auth.uid()));
drop policy if exists "Creators manage own discovery card" on public.creator_discovery_profiles;
create policy "Creators manage own discovery card" on public.creator_discovery_profiles for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Creators update own discovery card" on public.creator_discovery_profiles;
create policy "Creators update own discovery card" on public.creator_discovery_profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Creators remove own discovery card" on public.creator_discovery_profiles;
create policy "Creators remove own discovery card" on public.creator_discovery_profiles for delete to authenticated using (user_id = (select auth.uid()));
create or replace function public.touch_creator_discovery_profile()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
revoke all on function public.touch_creator_discovery_profile() from public, anon, authenticated;
drop trigger if exists touch_creator_discovery_profile on public.creator_discovery_profiles;
create trigger touch_creator_discovery_profile before update on public.creator_discovery_profiles for each row execute function public.touch_creator_discovery_profile();
