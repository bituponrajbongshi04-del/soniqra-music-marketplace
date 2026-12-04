-- Allow only the owner of a collaboration project to decide pending applications.
-- Column-level UPDATE is already restricted to status; this policy adds row-level ownership.
drop policy if exists "Project owners review pending applications" on public.collab_applications;

create policy "Project owners review pending applications"
on public.collab_applications
for update
to authenticated
using (
  status = 'pending'
  and exists (
    select 1
    from public.collab_projects p
    where p.id = project_id
      and p.owner_id = (select auth.uid())
  )
)
with check (
  status in ('accepted', 'declined')
  and exists (
    select 1
    from public.collab_projects p
    where p.id = project_id
      and p.owner_id = (select auth.uid())
  )
);
