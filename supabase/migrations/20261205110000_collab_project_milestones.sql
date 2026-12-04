-- Collaboration project milestones with owner-managed briefs and participant progress updates.
create table if not exists public.collab_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.collab_projects(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  due_at timestamptz,
  status text not null default 'todo' check (status in ('todo','in_progress','review','completed')),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists collab_milestones_project_due_idx on public.collab_milestones(project_id, due_at nulls last, created_at);
alter table public.collab_milestones enable row level security;
revoke all on public.collab_milestones from anon, authenticated;
grant select, insert, update on public.collab_milestones to authenticated;
drop policy if exists "Accepted participants read milestones" on public.collab_milestones;
create policy "Accepted participants read milestones" on public.collab_milestones for select to authenticated using (
  exists (select 1 from public.collab_projects p where p.id = collab_milestones.project_id
    and (p.owner_id = (select auth.uid()) or exists (
      select 1 from public.collab_applications a where a.project_id = p.id and a.applicant_id = (select auth.uid()) and a.status = 'accepted'
    )))
);
drop policy if exists "Project owners create milestones" on public.collab_milestones;
create policy "Project owners create milestones" on public.collab_milestones for insert to authenticated with check (
  created_by = (select auth.uid()) and exists (
    select 1 from public.collab_projects p where p.id = collab_milestones.project_id and p.owner_id = (select auth.uid())
  )
);
drop policy if exists "Participants update milestone progress" on public.collab_milestones;
create policy "Participants update milestone progress" on public.collab_milestones for update to authenticated using (
  exists (select 1 from public.collab_projects p where p.id = collab_milestones.project_id
    and (p.owner_id = (select auth.uid()) or exists (
      select 1 from public.collab_applications a where a.project_id = p.id and a.applicant_id = (select auth.uid()) and a.status = 'accepted'
    )))
) with check (
  exists (select 1 from public.collab_projects p where p.id = collab_milestones.project_id
    and (p.owner_id = (select auth.uid()) or exists (
      select 1 from public.collab_applications a where a.project_id = p.id and a.applicant_id = (select auth.uid()) and a.status = 'accepted'
    )))
);
create or replace function public.guard_collab_milestone_update()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare project_owner uuid;
begin
  if new.project_id <> old.project_id or new.created_by <> old.created_by or new.created_at <> old.created_at then
    raise exception 'Milestone identity fields cannot be changed';
  end if;
  select owner_id into project_owner from public.collab_projects where id = old.project_id;
  if project_owner is distinct from (select auth.uid()) then
    if new.title is distinct from old.title or new.description is distinct from old.description or new.due_at is distinct from old.due_at then
      raise exception 'Only the project owner can edit milestone details';
    end if;
  end if;
  new.updated_at := now();
  if new.status = 'completed' and old.status <> 'completed' then new.completed_at := now();
  elsif new.status <> 'completed' then new.completed_at := null;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_collab_milestone_update() from public, anon, authenticated;
drop trigger if exists guard_collab_milestone_update on public.collab_milestones;
create trigger guard_collab_milestone_update before update on public.collab_milestones for each row execute function public.guard_collab_milestone_update();
