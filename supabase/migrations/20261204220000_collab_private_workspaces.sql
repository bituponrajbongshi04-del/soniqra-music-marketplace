-- Private text workspace for accepted collaboration participants only.
create table if not exists public.collab_messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.collab_projects(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists collab_messages_project_created_idx on public.collab_messages(project_id, created_at asc);
alter table public.collab_messages enable row level security;
revoke all on public.collab_messages from anon, authenticated;
grant select, insert on public.collab_messages to authenticated;
drop policy if exists "Accepted collaborators read project messages" on public.collab_messages;
create policy "Accepted collaborators read project messages" on public.collab_messages
for select to authenticated using (
  exists (select 1 from public.collab_projects p where p.id = collab_messages.project_id
    and (p.owner_id = (select auth.uid()) or exists (
      select 1 from public.collab_applications a where a.project_id = p.id
      and a.applicant_id = (select auth.uid()) and a.status = 'accepted'
    )))
);
drop policy if exists "Accepted collaborators send project messages" on public.collab_messages;
create policy "Accepted collaborators send project messages" on public.collab_messages
for insert to authenticated with check (
  sender_id = (select auth.uid()) and exists (
    select 1 from public.collab_projects p where p.id = collab_messages.project_id
    and (p.owner_id = (select auth.uid()) or exists (
      select 1 from public.collab_applications a where a.project_id = p.id
      and a.applicant_id = (select auth.uid()) and a.status = 'accepted'
    ))
  )
);
