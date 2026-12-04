create table if not exists public.challenge_contests (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 4 and 100),
  description text not null check (char_length(description) between 10 and 1200),
  challenge_type text not null default 'beat_battle' check (challenge_type in ('beat_battle','remix','producer_showcase')),
  genre text not null default 'Any',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  voting_ends_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','open','voting','completed','cancelled')),
  rules text not null default 'Submit original work only. Do not use uncleared samples. One vote per account; creators cannot vote for their own entry.',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint challenge_dates_valid check (starts_at < ends_at and ends_at <= voting_ends_at)
);
create table if not exists public.challenge_submissions (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.challenge_contests(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete restrict,
  creator_id uuid not null references auth.users(id) on delete cascade,
  statement text not null default '' check (char_length(statement) <= 500),
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn')),
  vote_count integer not null default 0 check (vote_count >= 0),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  unique(contest_id, creator_id),
  unique(contest_id, track_id)
);
create table if not exists public.challenge_votes (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.challenge_contests(id) on delete cascade,
  submission_id uuid not null references public.challenge_submissions(id) on delete cascade,
  voter_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(contest_id, voter_id)
);
alter table public.challenge_contests enable row level security;
alter table public.challenge_submissions enable row level security;
alter table public.challenge_votes enable row level security;
drop policy if exists "Public can view active contests" on public.challenge_contests;
create policy "Public can view active contests" on public.challenge_contests for select to anon, authenticated using (status in ('open','voting','completed') or created_by = (select auth.uid()));
drop policy if exists "Staff manage contests" on public.challenge_contests;
create policy "Staff manage contests" on public.challenge_contests for all to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')))
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')) and created_by = (select auth.uid()));
drop policy if exists "Public view approved entries" on public.challenge_submissions;
create policy "Public view approved entries" on public.challenge_submissions for select to anon, authenticated using (status = 'approved' or creator_id = (select auth.uid()) or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')));
drop policy if exists "Creators submit own tracks" on public.challenge_submissions;
create policy "Creators submit own tracks" on public.challenge_submissions for insert to authenticated
with check (creator_id = (select auth.uid()) and status = 'pending'
  and exists (select 1 from public.tracks t where t.id = track_id and t.creator_id = (select auth.uid()) and t.status = 'published')
  and exists (select 1 from public.challenge_contests c where c.id = contest_id and c.status = 'open' and now() between c.starts_at and c.ends_at));
drop policy if exists "Creators withdraw own entries" on public.challenge_submissions;
create policy "Creators withdraw own entries" on public.challenge_submissions for update to authenticated
using (creator_id = (select auth.uid()) and status = 'pending')
with check (creator_id = (select auth.uid()) and status = 'withdrawn');
drop policy if exists "Staff review entries" on public.challenge_submissions;
create policy "Staff review entries" on public.challenge_submissions for update to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')))
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')));
drop policy if exists "Users view own votes" on public.challenge_votes;
create policy "Users view own votes" on public.challenge_votes for select to authenticated using (voter_id = (select auth.uid()));
drop policy if exists "Authenticated users cast one vote" on public.challenge_votes;
create policy "Authenticated users cast one vote" on public.challenge_votes for insert to authenticated
with check (voter_id = (select auth.uid()) and exists (
  select 1 from public.challenge_submissions s join public.challenge_contests c on c.id = s.contest_id
  where s.id = submission_id and s.contest_id = challenge_votes.contest_id and s.status = 'approved'
  and s.creator_id <> (select auth.uid()) and c.status = 'voting' and now() > c.ends_at and now() <= c.voting_ends_at));
create or replace function app_private.guard_challenge_vote()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.challenge_submissions set vote_count = vote_count + 1
  where id = new.submission_id and contest_id = new.contest_id and status = 'approved';
  if not found then raise exception 'This entry is not eligible for voting'; end if;
  return new;
end;
$$;
revoke all on function app_private.guard_challenge_vote() from public, anon, authenticated;
drop trigger if exists challenge_vote_count_trigger on public.challenge_votes;
create trigger challenge_vote_count_trigger before insert on public.challenge_votes for each row execute function app_private.guard_challenge_vote();
grant select on public.challenge_contests to anon, authenticated;
grant insert, update, delete on public.challenge_contests to authenticated;
grant select, insert on public.challenge_submissions to authenticated;
grant select on public.challenge_submissions to anon;
revoke update on public.challenge_submissions from authenticated;
grant update (status, reviewed_at, reviewed_by) on public.challenge_submissions to authenticated;
grant select, insert on public.challenge_votes to authenticated;
