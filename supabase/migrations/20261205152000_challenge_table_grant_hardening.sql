revoke all on table public.challenge_contests from public, anon, authenticated;
revoke all on table public.challenge_submissions from public, anon, authenticated;
revoke all on table public.challenge_votes from public, anon, authenticated;
grant select on public.challenge_contests to anon, authenticated;
grant insert, update, delete on public.challenge_contests to authenticated;
grant select on public.challenge_submissions to anon, authenticated;
grant insert on public.challenge_submissions to authenticated;
grant update (status, reviewed_at, reviewed_by) on public.challenge_submissions to authenticated;
grant select, insert on public.challenge_votes to authenticated;
