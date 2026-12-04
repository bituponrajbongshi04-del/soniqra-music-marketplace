-- SONIQRA real event-driven notification center
create schema if not exists app_private;
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  type text not null, title text not null, body text not null,
  href text, metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), read_at timestamptz
);
create index if not exists notifications_recipient_created_idx on public.notifications(recipient_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications(recipient_id) where read_at is null;
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications" on public.notifications for select to authenticated using ((select auth.uid()) = recipient_id);
drop policy if exists "Users mark own notifications read" on public.notifications;
create policy "Users mark own notifications read" on public.notifications for update to authenticated using ((select auth.uid()) = recipient_id) with check ((select auth.uid()) = recipient_id);

create or replace function app_private.notify_track_status_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if old.status is distinct from new.status and old.status = 'under_review' and new.status in ('published','rejected') then
  insert into public.notifications(recipient_id,type,title,body,href,metadata) values (
   new.creator_id, case when new.status='published' then 'track_published' else 'track_rejected' end,
   case when new.status='published' then 'Your release is live' else 'Your release needs changes' end,
   case when new.status='published' then '"'||new.title||'" has been approved and is now in the marketplace.' else '"'||new.title||'" was not approved. Check your creator studio for its status.' end,
   'My dashboard', jsonb_build_object('track_id',new.id,'status',new.status));
 end if; return new;
end $$;

create or replace function app_private.notify_collab_application() returns trigger language plpgsql security definer set search_path = '' as $$
declare project_owner uuid; project_title text;
begin
 select owner_id,title into project_owner,project_title from public.collab_projects where id=new.project_id;
 if project_owner is not null and project_owner<>new.applicant_id then
  insert into public.notifications(recipient_id,actor_id,type,title,body,href,metadata) values
  (project_owner,new.applicant_id,'collab_application','New collaboration application',
   'Someone applied to join "'||coalesce(project_title,'your project')||'".','Collab Exchange',
   jsonb_build_object('project_id',new.project_id,'application_id',new.id));
 end if; return new;
end $$;

create or replace function app_private.notify_collab_application_decision() returns trigger language plpgsql security definer set search_path = '' as $$
declare project_title text;
begin
 if old.status is distinct from new.status and new.status in ('accepted','declined') then
  select title into project_title from public.collab_projects where id=new.project_id;
  insert into public.notifications(recipient_id,type,title,body,href,metadata) values
  (new.applicant_id,case when new.status='accepted' then 'collab_accepted' else 'collab_declined' end,
   case when new.status='accepted' then 'Your collaboration application was accepted' else 'Your collaboration application was declined' end,
   'Your application for "'||coalesce(project_title,'a collaboration project')||'" was '||new.status||'.',
   'Collab Exchange',jsonb_build_object('project_id',new.project_id,'application_id',new.id,'status',new.status));
 end if; return new;
end $$;

create or replace function app_private.notify_collab_agreement_approval() returns trigger language plpgsql security definer set search_path = '' as $$
declare agreement_creator uuid; project_owner uuid; project_title text;
begin
 select a.created_by,p.owner_id,p.title into agreement_creator,project_owner,project_title
 from public.collab_agreements a join public.collab_projects p on p.id=a.project_id where a.id=new.agreement_id;
 if agreement_creator is not null and agreement_creator<>new.user_id then
  insert into public.notifications(recipient_id,actor_id,type,title,body,href,metadata) values
  (agreement_creator,new.user_id,'collab_agreement_approved','A collaboration term was approved',
   'A participant approved the agreement for "'||coalesce(project_title,'your project')||'".','Collab Exchange',
   jsonb_build_object('agreement_id',new.agreement_id));
 end if;
 if project_owner is not null and project_owner<>new.user_id and project_owner is distinct from agreement_creator then
  insert into public.notifications(recipient_id,actor_id,type,title,body,href,metadata) values
  (project_owner,new.user_id,'collab_agreement_approved','A collaboration term was approved',
   'A participant approved the agreement for "'||coalesce(project_title,'your project')||'".','Collab Exchange',
   jsonb_build_object('agreement_id',new.agreement_id));
 end if; return new;
end $$;

create or replace function app_private.notify_purchase_paid() returns trigger language plpgsql security definer set search_path = '' as $$
declare track_title text;
begin
 if old.payment_status is distinct from new.payment_status and new.payment_status='paid' then
  select t.title into track_title from public.track_licenses l join public.tracks t on t.id=l.track_id where l.id=new.license_id;
  if new.creator_id<>new.buyer_id then
   insert into public.notifications(recipient_id,actor_id,type,title,body,href,metadata) values
   (new.creator_id,new.buyer_id,'purchase_paid','You made a sale',
    'A buyer purchased a license for "'||coalesce(track_title,'your sound')||'".','My dashboard',
    jsonb_build_object('purchase_id',new.id,'amount_cents',new.amount_cents,'currency',new.currency));
  end if;
  insert into public.notifications(recipient_id,type,title,body,href,metadata) values
  (new.buyer_id,'purchase_receipt','Purchase confirmed',
   'Your license purchase for "'||coalesce(track_title,'a sound')||'" is confirmed.','Your cart',
   jsonb_build_object('purchase_id',new.id,'amount_cents',new.amount_cents,'currency',new.currency));
 end if; return new;
end $$;

drop trigger if exists trg_notify_track_status_change on public.tracks;
create trigger trg_notify_track_status_change after update of status on public.tracks for each row execute function app_private.notify_track_status_change();
drop trigger if exists trg_notify_collab_application on public.collab_applications;
create trigger trg_notify_collab_application after insert on public.collab_applications for each row execute function app_private.notify_collab_application();
drop trigger if exists trg_notify_collab_application_decision on public.collab_applications;
create trigger trg_notify_collab_application_decision after update of status on public.collab_applications for each row execute function app_private.notify_collab_application_decision();
drop trigger if exists trg_notify_collab_agreement_approval on public.collab_agreement_approvals;
create trigger trg_notify_collab_agreement_approval after insert on public.collab_agreement_approvals for each row execute function app_private.notify_collab_agreement_approval();
drop trigger if exists trg_notify_purchase_paid on public.purchases;
create trigger trg_notify_purchase_paid after update of payment_status on public.purchases for each row execute function app_private.notify_purchase_paid();
revoke all on schema app_private from public,anon,authenticated;
revoke all on all functions in schema app_private from public,anon,authenticated;

-- Index the actor foreign key to keep event-history joins efficient.
create index if not exists notifications_actor_id_idx on public.notifications(actor_id);
