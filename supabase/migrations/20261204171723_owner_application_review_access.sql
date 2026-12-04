-- Let project owners review applications without granting broad row edits.
revoke update on table public.collab_applications from anon, authenticated;
revoke update (id, project_id, applicant_id, message, status, created_at)
on table public.collab_applications from anon, authenticated;
grant update (status) on table public.collab_applications to authenticated;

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