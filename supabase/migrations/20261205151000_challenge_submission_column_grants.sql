revoke update on public.challenge_submissions from authenticated;
grant update (status, reviewed_at, reviewed_by) on public.challenge_submissions to authenticated;
