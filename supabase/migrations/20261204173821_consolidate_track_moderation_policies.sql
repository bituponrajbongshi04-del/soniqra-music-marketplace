-- Consolidate track policies to avoid duplicate permissive SELECT/UPDATE policies.
drop policy if exists "Moderators review submitted tracks" on public.tracks;
drop policy if exists "Published tracks are public; creators see their drafts" on public.tracks;
create policy "Published tracks are public; creators and moderators can review"
on public.tracks
for select
to public
using (
  status = 'published'
  or creator_id = (select auth.uid())
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('moderator'::public.account_role, 'admin'::public.account_role)
  )
);

drop policy if exists "Creators update their own tracks" on public.tracks;
drop policy if exists "Moderators decide submitted tracks" on public.tracks;
create policy "Creators and moderators update tracks"
on public.tracks
for update
to authenticated
using (
  creator_id = (select auth.uid())
  or (
    status = 'under_review'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('moderator'::public.account_role, 'admin'::public.account_role)
    )
  )
)
with check (
  creator_id = (select auth.uid())
  or (
    status in ('published', 'rejected')
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('moderator'::public.account_role, 'admin'::public.account_role)
    )
  )
);
