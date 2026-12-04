drop policy if exists "Staff manage contests" on public.challenge_contests;
drop policy if exists "Staff create contests" on public.challenge_contests;
drop policy if exists "Staff update contests" on public.challenge_contests;
drop policy if exists "Staff delete contests" on public.challenge_contests;
drop policy if exists "Public can view active contests" on public.challenge_contests;
create policy "View active or staff contests" on public.challenge_contests for select to anon, authenticated
using (status in ('open','voting','completed') or created_by = (select auth.uid()) or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')));
create policy "Staff create contests" on public.challenge_contests for insert to authenticated
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')) and created_by = (select auth.uid()));
create policy "Staff update contests" on public.challenge_contests for update to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')))
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')));
create policy "Staff delete contests" on public.challenge_contests for delete to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')));
drop policy if exists "Creators withdraw own entries" on public.challenge_submissions;
drop policy if exists "Staff review entries" on public.challenge_submissions;
create policy "Creators withdraw or staff review entries" on public.challenge_submissions for update to authenticated
using ((creator_id = (select auth.uid()) and status = 'pending') or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')))
with check ((creator_id = (select auth.uid()) and status = 'withdrawn') or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')));
