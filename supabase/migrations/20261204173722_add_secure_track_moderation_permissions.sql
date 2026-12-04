-- Keep track updates least-privilege and allow moderators to review submitted releases.
drop policy if exists "Moderators review submitted tracks" on public.tracks;
drop policy if exists "Moderators decide submitted tracks" on public.tracks;

create policy "Moderators review submitted tracks"
on public.tracks
for select
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('moderator'::public.account_role, 'admin'::public.account_role)
  )
);

create policy "Moderators decide submitted tracks"
on public.tracks
for update
to authenticated
using (
  status = 'under_review'
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('moderator'::public.account_role, 'admin'::public.account_role)
  )
)
with check (
  status in ('published', 'rejected')
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('moderator'::public.account_role, 'admin'::public.account_role)
  )
);

-- The current creator UI only edits release status. Do not grant broad row updates.
revoke update on public.tracks from authenticated;
grant update (status) on public.tracks to authenticated;
