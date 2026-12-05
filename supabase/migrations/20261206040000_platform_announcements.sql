create table if not exists public.platform_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 4 and 100),
  body text not null check (char_length(body) between 10 and 1200),
  severity text not null default 'info' check (severity in ('info','success','warning')),
  is_active boolean not null default false,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_announcement_dates_valid check (ends_at is null or starts_at < ends_at)
);

create index if not exists platform_announcements_active_window_idx
on public.platform_announcements (starts_at desc, ends_at)
where is_active = true;

alter table public.platform_announcements enable row level security;
drop policy if exists "Public read active platform announcements" on public.platform_announcements;
create policy "Public read active platform announcements"
on public.platform_announcements for select to anon, authenticated
using (
  (is_active = true and starts_at <= now() and (ends_at is null or ends_at > now()))
  or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'::public.account_role)
);
drop policy if exists "Admins create platform announcements" on public.platform_announcements;
create policy "Admins create platform announcements"
on public.platform_announcements for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'::public.account_role)
);
drop policy if exists "Admins update platform announcements" on public.platform_announcements;
create policy "Admins update platform announcements"
on public.platform_announcements for update to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'::public.account_role))
with check (
  created_by = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'::public.account_role)
);
drop policy if exists "Admins delete platform announcements" on public.platform_announcements;
create policy "Admins delete platform announcements"
on public.platform_announcements for delete to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'::public.account_role));

grant select on public.platform_announcements to anon, authenticated;
grant insert, delete on public.platform_announcements to authenticated;
revoke update on public.platform_announcements from authenticated;
grant update (title, body, severity, is_active, starts_at, ends_at, updated_at) on public.platform_announcements to authenticated;

create or replace function app_private.audit_platform_announcement_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_id uuid;
  v_event text;
  v_summary text;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_id := (v_row->>'id')::uuid;
  v_event := 'platform_announcement.' || lower(tg_op);
  v_summary := case
    when tg_op = 'INSERT' then 'Platform announcement created: ' || coalesce(v_row->>'title','(untitled)')
    when tg_op = 'DELETE' then 'Platform announcement deleted: ' || coalesce(v_row->>'title','(untitled)')
    else 'Platform announcement updated: ' || coalesce(v_row->>'title','(untitled)')
  end;
  insert into public.platform_audit_events(actor_id,event_type,entity_type,entity_id,summary,details)
  values (auth.uid(),v_event,'platform_announcement',v_id,v_summary,
    jsonb_build_object('operation',tg_op,'active',v_row->'is_active','severity',v_row->'severity'));
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function app_private.audit_platform_announcement_change() from public, anon, authenticated;
drop trigger if exists audit_platform_announcement_change on public.platform_announcements;
create trigger audit_platform_announcement_change
after insert or update or delete on public.platform_announcements
for each row execute function app_private.audit_platform_announcement_change();

create or replace function app_private.set_platform_announcement_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function app_private.set_platform_announcement_updated_at() from public, anon, authenticated;
drop trigger if exists set_platform_announcement_updated_at on public.platform_announcements;
create trigger set_platform_announcement_updated_at
before update on public.platform_announcements
for each row execute function app_private.set_platform_announcement_updated_at();