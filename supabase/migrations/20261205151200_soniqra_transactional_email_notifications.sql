-- SONIQRA transactional email delivery queue and event coverage.
create table if not exists public.email_outbox (
 id uuid primary key default gen_random_uuid(),
 notification_id uuid not null unique references public.notifications(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
 attempts integer not null default 0 check (attempts >= 0),
 next_attempt_at timestamptz not null default now(),
 provider_message_id text,
 last_error text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 sent_at timestamptz
);
create index if not exists email_outbox_due_idx on public.email_outbox(next_attempt_at,created_at) where status in ('pending','sending');
alter table public.email_outbox enable row level security;
revoke all on public.email_outbox from anon,authenticated;
grant all on public.email_outbox to service_role;

create or replace function app_private.enqueue_notification_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.email_outbox(notification_id,recipient_id) values(new.id,new.recipient_id)
 on conflict(notification_id) do nothing;
 return new;
end;
$$;
drop trigger if exists trg_enqueue_notification_email on public.notifications;
create trigger trg_enqueue_notification_email after insert on public.notifications
for each row execute function app_private.enqueue_notification_email();

create or replace function public.claim_email_outbox(p_limit integer default 20)
returns table(id uuid,notification_id uuid,recipient_id uuid,attempts integer)
language plpgsql security definer set search_path = '' as $$
begin
 if current_setting('request.jwt.claim.role',true) <> 'service_role' then
  raise exception 'service role required' using errcode='42501';
 end if;
 return query
 with picked as (
  select q.id from public.email_outbox q
  where (q.status='pending' and q.next_attempt_at<=now())
     or (q.status='sending' and q.updated_at<now()-interval '10 minutes')
  order by q.created_at for update skip locked
  limit greatest(1,least(coalesce(p_limit,20),100))
 )
 update public.email_outbox q set status='sending',attempts=q.attempts+1,updated_at=now()
 from picked where q.id=picked.id
 returning q.id,q.notification_id,q.recipient_id,q.attempts;
end;
$$;
revoke all on function public.claim_email_outbox(integer) from public,anon,authenticated;
grant execute on function public.claim_email_outbox(integer) to service_role;

create or replace function app_private.notify_release_submission_events()
returns trigger language plpgsql security definer set search_path = '' as $$
declare event_type text; event_title text; event_body text;
begin
 if tg_op='INSERT' then
  if new.status='scheduled' then
   event_type:='release_scheduled'; event_title:='Your release is scheduled';
   event_body:='"'||new.title||'" is scheduled for release. Review its schedule in your creator dashboard.';
  elsif new.status='under_review' then
   event_type:='release_submitted'; event_title:='Your release was submitted';
   event_body:='"'||new.title||'" has been submitted and is waiting for review.';
  elsif new.status='published' then
   event_type:='track_published'; event_title:='Your release is live';
   event_body:='"'||new.title||'" is approved and now available in the marketplace.';
  end if;
 elsif old.status is distinct from new.status then
  if new.status='scheduled' and old.status in ('draft','rejected') then
   event_type:='release_scheduled'; event_title:='Your release is scheduled';
   event_body:='"'||new.title||'" is scheduled for release. Review its schedule in your creator dashboard.';
  elsif new.status='under_review' and old.status in ('draft','rejected','scheduled') then
   event_type:='release_submitted'; event_title:='Your release is in review';
   event_body:='"'||new.title||'" has been submitted and is waiting for review.';
  elsif new.status='published' and old.status<>'under_review' then
   event_type:='track_published'; event_title:='Your release is live';
   event_body:='"'||new.title||'" is approved and now available in the marketplace.';
  end if;
 end if;
 if event_type is not null then
  insert into public.notifications(recipient_id,type,title,body,href,metadata)
  values(new.creator_id,event_type,event_title,event_body,'My dashboard',jsonb_build_object('track_id',new.id,'status',new.status));
 end if;
 return new;
end;
$$;
drop trigger if exists trg_notify_release_submission_events on public.tracks;
create trigger trg_notify_release_submission_events after insert or update of status on public.tracks
for each row execute function app_private.notify_release_submission_events();

create or replace function app_private.notify_active_platform_announcement()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.is_active and (tg_op='INSERT' or not old.is_active or old.title is distinct from new.title
  or old.body is distinct from new.body or old.severity is distinct from new.severity) then
  insert into public.notifications(recipient_id,type,title,body,href,metadata)
  select u.id,'platform_announcement',new.title,new.body,'Notifications',
   jsonb_build_object('announcement_id',new.id,'severity',new.severity)
  from auth.users u where u.email is not null;
 end if;
 return new;
end;
$$;
drop trigger if exists trg_notify_active_platform_announcement on public.platform_announcements;
create trigger trg_notify_active_platform_announcement after insert or update of is_active,title,body,severity
on public.platform_announcements for each row execute function app_private.notify_active_platform_announcement();

create or replace function app_private.notify_profile_identity_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if old.username is distinct from new.username or old.display_name is distinct from new.display_name then
  insert into public.notifications(recipient_id,type,title,body,href,metadata)
  values(new.id,'profile_updated','Your profile was updated',
   'Your SONIQRA profile name or username has been updated successfully.',
   'Notifications',jsonb_build_object('username',new.username,'display_name',new.display_name));
 end if;
 return new;
end;
$$;
drop trigger if exists trg_notify_profile_identity_change on public.profiles;
create trigger trg_notify_profile_identity_change after update of username,display_name on public.profiles
for each row execute function app_private.notify_profile_identity_change();

create or replace function app_private.notify_challenge_submission_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
declare contest_title text;
begin
 if old.status is distinct from new.status and new.status in ('approved','rejected') then
  select title into contest_title from public.challenge_contests where id=new.contest_id;
  insert into public.notifications(recipient_id,type,title,body,href,metadata)
  values(new.creator_id,case when new.status='approved' then 'challenge_submission_approved' else 'challenge_submission_rejected' end,
   case when new.status='approved' then 'Your challenge entry was approved' else 'Your challenge entry was not approved' end,
   'Your submission for "'||coalesce(contest_title,'a SONIQRA challenge')||'" was '||new.status||'.',
   'Challenges',jsonb_build_object('contest_id',new.contest_id,'submission_id',new.id,'status',new.status));
 end if;
 return new;
end;
$$;
drop trigger if exists trg_notify_challenge_submission_decision on public.challenge_submissions;
create trigger trg_notify_challenge_submission_decision after update of status on public.challenge_submissions
for each row execute function app_private.notify_challenge_submission_decision();

create or replace function app_private.notify_challenge_lifecycle()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if old.status is distinct from new.status and new.status in ('completed','cancelled') then
  insert into public.notifications(recipient_id,type,title,body,href,metadata)
  select distinct s.creator_id,'challenge_'||new.status,
   case when new.status='completed' then 'A SONIQRA challenge has ended' else 'A SONIQRA challenge was cancelled' end,
   '"'||new.title||'" has been '||new.status||'.','Challenges',
   jsonb_build_object('contest_id',new.id,'status',new.status)
  from public.challenge_submissions s where s.contest_id=new.id and s.status<>'withdrawn';
 end if;
 return new;
end;
$$;
drop trigger if exists trg_notify_challenge_lifecycle on public.challenge_contests;
create trigger trg_notify_challenge_lifecycle after update of status on public.challenge_contests
for each row execute function app_private.notify_challenge_lifecycle();
