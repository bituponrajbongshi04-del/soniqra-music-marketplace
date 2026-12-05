-- Targeted, priority-aware admin notifications with reliable scheduled delivery.
alter table public.platform_announcements
  add column if not exists audience text not null default 'all',
  add column if not exists target_user_id uuid references public.profiles(id) on delete set null,
  add column if not exists priority text not null default 'normal',
  add column if not exists notification_sent_at timestamptz;

alter table public.platform_announcements
  drop constraint if exists platform_announcements_audience_check,
  add constraint platform_announcements_audience_check
    check (audience in ('all','creator','listener','moderator','individual')),
  drop constraint if exists platform_announcements_priority_check,
  add constraint platform_announcements_priority_check
    check (priority in ('low','normal','high','urgent')),
  drop constraint if exists platform_announcements_target_check,
  add constraint platform_announcements_target_check
    check ((audience = 'individual' and target_user_id is not null) or (audience <> 'individual' and target_user_id is null));

-- Preserve delivery history for existing announcements; don't resend old messages.
update public.platform_announcements
set notification_sent_at = coalesce(updated_at, created_at, now())
where notification_sent_at is null;

create index if not exists idx_platform_announcements_due_dispatch
  on public.platform_announcements(starts_at)
  where is_active = true and notification_sent_at is null;

create or replace function app_private.dispatch_due_platform_announcements()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  announcement record;
  inserted_count integer := 0;
  affected_rows integer := 0;
begin
  for announcement in
    select id, title, body, severity, priority, audience, target_user_id
    from public.platform_announcements
    where is_active = true
      and starts_at <= now()
      and (ends_at is null or ends_at > now())
      and notification_sent_at is null
    order by starts_at asc
    for update skip locked
  loop
    insert into public.notifications(recipient_id, type, title, body, href, metadata)
    select p.id, 'platform_announcement', announcement.title, announcement.body, 'Notifications',
      jsonb_build_object(
        'announcement_id', announcement.id,
        'severity', announcement.severity,
        'priority', announcement.priority,
        'audience', announcement.audience
      )
    from public.profiles p
    where announcement.audience = 'all'
      or (announcement.audience = 'individual' and p.id = announcement.target_user_id)
      or (announcement.audience <> 'individual' and p.role::text = announcement.audience);

    get diagnostics affected_rows = row_count;
    update public.platform_announcements
      set notification_sent_at = now()
      where id = announcement.id;
    inserted_count := inserted_count + affected_rows;
    affected_rows := 0;
  end loop;
  return inserted_count;
end;
$$;

revoke all on function app_private.dispatch_due_platform_announcements() from public, anon, authenticated;

create or replace function app_private.notify_active_platform_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (
    old.title is distinct from new.title
    or old.body is distinct from new.body
    or old.severity is distinct from new.severity
    or old.priority is distinct from new.priority
    or old.audience is distinct from new.audience
    or old.target_user_id is distinct from new.target_user_id
    or old.is_active is distinct from new.is_active
    or old.starts_at is distinct from new.starts_at
    or old.ends_at is distinct from new.ends_at
  ) then
    update public.platform_announcements
      set notification_sent_at = null
      where id = new.id;
  end if;

  if new.is_active and new.starts_at <= now() and (new.ends_at is null or new.ends_at > now()) then
    perform app_private.dispatch_due_platform_announcements();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_active_platform_announcement on public.platform_announcements;
create trigger trg_notify_active_platform_announcement
after insert or update of title, body, severity, priority, audience, target_user_id, is_active, starts_at, ends_at
on public.platform_announcements
for each row execute function app_private.notify_active_platform_announcement();

do $$
begin
  if exists (select 1 from cron.job where jobname = 'soniqra-dispatch-platform-announcements') then
    perform cron.unschedule('soniqra-dispatch-platform-announcements');
  end if;
  perform cron.schedule(
    'soniqra-dispatch-platform-announcements',
    '* * * * *',
    'select app_private.dispatch_due_platform_announcements();'
  );
end $$;
