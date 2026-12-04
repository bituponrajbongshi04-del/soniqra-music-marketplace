create table if not exists public.platform_audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null check (char_length(event_type) between 3 and 80),
  entity_type text not null check (char_length(entity_type) between 2 and 40),
  entity_id uuid,
  summary text not null check (char_length(summary) between 3 and 240),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.platform_audit_events enable row level security;
revoke all on table public.platform_audit_events from public, anon, authenticated;
grant select on public.platform_audit_events to authenticated;
drop policy if exists "Staff read platform audit" on public.platform_audit_events;
create policy "Staff read platform audit" on public.platform_audit_events for select to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','moderator')));
create index if not exists platform_audit_events_created_idx on public.platform_audit_events(created_at desc);
create index if not exists platform_audit_events_entity_idx on public.platform_audit_events(entity_type, entity_id, created_at desc);
create or replace function app_private.audit_platform_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
  v_new text;
  v_type text;
  v_entity text;
  v_summary text;
begin
  v_old := to_jsonb(old)->>'status';
  v_new := to_jsonb(new)->>'status';
  if v_old is distinct from v_new then
    v_entity := tg_table_name;
    v_type := tg_table_name || '.status_changed';
    v_summary := tg_table_name || ' status changed from ' || coalesce(v_old,'(none)') || ' to ' || coalesce(v_new,'(none)');
    insert into public.platform_audit_events(actor_id,event_type,entity_type,entity_id,summary,details)
    values (auth.uid(),v_type,v_entity,(to_jsonb(new)->>'id')::uuid,v_summary,
      jsonb_build_object('from',v_old,'to',v_new));
  end if;
  return new;
end;
$$;
revoke all on function app_private.audit_platform_status_change() from public, anon, authenticated;
drop trigger if exists audit_track_status_change on public.tracks;
create trigger audit_track_status_change after update of status on public.tracks
for each row execute function app_private.audit_platform_status_change();
drop trigger if exists audit_challenge_submission_status_change on public.challenge_submissions;
create trigger audit_challenge_submission_status_change after update of status on public.challenge_submissions
for each row execute function app_private.audit_platform_status_change();
drop trigger if exists audit_challenge_contest_status_change on public.challenge_contests;
create trigger audit_challenge_contest_status_change after update of status on public.challenge_contests
for each row execute function app_private.audit_platform_status_change();
