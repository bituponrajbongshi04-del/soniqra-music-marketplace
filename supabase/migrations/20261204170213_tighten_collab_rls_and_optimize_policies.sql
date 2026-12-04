-- Recreate the collaboration and catalogue policies with init-plan-friendly auth.uid() calls.
-- Existing policies are replaced by name so this migration is safe to re-run on a clean baseline.

drop policy if exists "Public profiles are readable" on public.profiles;
drop policy if exists "Users update their own profile" on public.profiles;
create policy "Public profiles are readable" on public.profiles
for select to public using (true);
create policy "Users update their own profile" on public.profiles
for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists "Published tracks are public; creators see their drafts" on public.tracks;
drop policy if exists "Creators insert their own tracks" on public.tracks;
drop policy if exists "Creators update their own tracks" on public.tracks;
drop policy if exists "Creators delete their own tracks" on public.tracks;
create policy "Published tracks are public; creators see their drafts" on public.tracks
for select to public using (status = 'published' or creator_id = (select auth.uid()));
create policy "Creators insert their own tracks" on public.tracks
for insert to authenticated with check (creator_id = (select auth.uid()));
create policy "Creators update their own tracks" on public.tracks
for update to authenticated
using (creator_id = (select auth.uid()))
with check (creator_id = (select auth.uid()));
create policy "Creators delete their own tracks" on public.tracks
for delete to authenticated using (creator_id = (select auth.uid()));

drop policy if exists "Licenses for published tracks are public" on public.track_licenses;
drop policy if exists "Creators manage licenses for own tracks" on public.track_licenses;
drop policy if exists "Creators insert licenses for own tracks" on public.track_licenses;
drop policy if exists "Creators update licenses for own tracks" on public.track_licenses;
drop policy if exists "Creators delete licenses for own tracks" on public.track_licenses;
create policy "Licenses for published tracks are public" on public.track_licenses
for select to public using (
  exists (
    select 1 from public.tracks t
    where t.id = track_id
      and (t.status = 'published' or t.creator_id = (select auth.uid()))
  )
);
create policy "Creators insert licenses for own tracks" on public.track_licenses
for insert to authenticated with check (
  exists (select 1 from public.tracks t where t.id = track_id and t.creator_id = (select auth.uid()))
);
create policy "Creators update licenses for own tracks" on public.track_licenses
for update to authenticated
using (exists (select 1 from public.tracks t where t.id = track_id and t.creator_id = (select auth.uid())))
with check (exists (select 1 from public.tracks t where t.id = track_id and t.creator_id = (select auth.uid())));
create policy "Creators delete licenses for own tracks" on public.track_licenses
for delete to authenticated using (
  exists (select 1 from public.tracks t where t.id = track_id and t.creator_id = (select auth.uid()))
);

drop policy if exists "Open collabs are public" on public.collab_projects;
drop policy if exists "Creators create collab projects" on public.collab_projects;
drop policy if exists "Owners update collab projects" on public.collab_projects;
drop policy if exists "Owners delete collab projects" on public.collab_projects;
create policy "Open collabs are public" on public.collab_projects
for select to public using (status = 'open' or owner_id = (select auth.uid()));
create policy "Creators create collab projects" on public.collab_projects
for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Owners update collab projects" on public.collab_projects
for update to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));
create policy "Owners delete collab projects" on public.collab_projects
for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists "Applicants and project owners can view applications" on public.collab_applications;
drop policy if exists "Users apply as themselves" on public.collab_applications;
create policy "Applicants and project owners can view applications" on public.collab_applications
for select to authenticated using (
  applicant_id = (select auth.uid())
  or exists (
    select 1 from public.collab_projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  )
);
create policy "Users apply as themselves" on public.collab_applications
for insert to authenticated with check (
  applicant_id = (select auth.uid())
  and exists (
    select 1 from public.collab_projects p
    where p.id = project_id and p.status = 'open'
  )
);

drop policy if exists "Collaboration participants can read agreements" on public.collab_agreements;
drop policy if exists "Project owner creates agreement proposals" on public.collab_agreements;
create policy "Collaboration participants can read agreements" on public.collab_agreements
for select to authenticated using (
  created_by = (select auth.uid())
  or exists (
    select 1 from public.collab_projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  )
  or exists (
    select 1 from public.collab_applications ca
    where ca.project_id = project_id
      and ca.applicant_id = (select auth.uid())
      and ca.status = 'accepted'
  )
);
create policy "Project owner creates agreement proposals" on public.collab_agreements
for insert to authenticated with check (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.collab_projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  )
);

drop policy if exists "Participants can read their approvals" on public.collab_agreement_approvals;
drop policy if exists "Project participants approve as themselves" on public.collab_agreement_approvals;
create policy "Participants can read their approvals" on public.collab_agreement_approvals
for select to authenticated using (
  user_id = (select auth.uid())
  or exists (
    select 1
    from public.collab_agreements a
    join public.collab_projects p on p.id = a.project_id
    where a.id = agreement_id and p.owner_id = (select auth.uid())
  )
);
create policy "Project participants approve as themselves" on public.collab_agreement_approvals
for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.collab_agreements a
    join public.collab_projects p on p.id = a.project_id
    where a.id = agreement_id
      and a.all_parties_approved = false
      and (
        p.owner_id = (select auth.uid())
        or exists (
          select 1 from public.collab_applications ca
          where ca.project_id = p.id
            and ca.applicant_id = (select auth.uid())
            and ca.status = 'accepted'
        )
      )
  )
);

drop policy if exists "Buyers and creators can view purchases" on public.purchases;
create policy "Buyers and creators can view purchases" on public.purchases
for select to authenticated using (
  buyer_id = (select auth.uid()) or creator_id = (select auth.uid())
);

drop policy if exists "Creators can view their subscription" on public.creator_subscriptions;
create policy "Creators can view their subscription" on public.creator_subscriptions
for select to authenticated using (creator_id = (select auth.uid()));

create index if not exists tracks_creator_created_idx on public.tracks (creator_id, created_at desc);
create index if not exists track_licenses_track_idx on public.track_licenses (track_id);
create index if not exists collab_projects_owner_created_idx on public.collab_projects (owner_id, created_at desc);
create index if not exists collab_applications_applicant_idx on public.collab_applications (applicant_id);
create index if not exists collab_agreements_project_idx on public.collab_agreements (project_id);
create index if not exists collab_agreements_created_by_idx on public.collab_agreements (created_by);
create index if not exists collab_agreement_approvals_user_idx on public.collab_agreement_approvals (user_id);
create index if not exists creator_subscriptions_creator_idx on public.creator_subscriptions (creator_id);
create index if not exists purchases_buyer_created_idx on public.purchases (buyer_id, created_at desc);
create index if not exists purchases_creator_created_idx on public.purchases (creator_id, created_at desc);
create index if not exists purchases_license_idx on public.purchases (license_id);