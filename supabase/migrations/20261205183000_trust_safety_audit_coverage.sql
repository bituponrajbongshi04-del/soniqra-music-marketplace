create or replace function app_private.audit_profile_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role is distinct from new.role then
    insert into public.platform_audit_events(actor_id,event_type,entity_type,entity_id,summary,details)
    values (auth.uid(),'profile.role_changed','profile',new.id,
      'Member role changed from '||old.role::text||' to '||new.role::text,
      jsonb_build_object('from',old.role::text,'to',new.role::text));
  end if;
  return new;
end;
$$;
revoke all on function app_private.audit_profile_role_change() from public, anon, authenticated;
drop trigger if exists audit_profile_role_change on public.profiles;
create trigger audit_profile_role_change after update of role on public.profiles
for each row execute function app_private.audit_profile_role_change();

create or replace function app_private.audit_collab_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.platform_audit_events(actor_id,event_type,entity_type,entity_id,summary,details)
  values (auth.uid(),'collab_agreement.participant_approved','collab_agreement',new.agreement_id,
    'A collaboration agreement received a participant approval',
    jsonb_build_object('participant_id',new.user_id,'approved_at',new.approved_at));
  return new;
end;
$$;
revoke all on function app_private.audit_collab_approval() from public, anon, authenticated;
drop trigger if exists audit_collab_approval on public.collab_agreement_approvals;
create trigger audit_collab_approval after insert on public.collab_agreement_approvals
for each row execute function app_private.audit_collab_approval();

create or replace function app_private.audit_copyright_report_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.platform_audit_events(actor_id,event_type,entity_type,entity_id,summary,details)
    values (new.reporter_id,'copyright_report.submitted','copyright_report',new.id,
      'A new copyright report was submitted',
      jsonb_build_object('claim_type',new.claim_type,'status',new.status));
    return new;
  end if;
  if old.status is distinct from new.status then
    insert into public.platform_audit_events(actor_id,event_type,entity_type,entity_id,summary,details)
    values (auth.uid(),'copyright_report.status_changed','copyright_report',new.id,
      'Copyright report status changed from '||old.status||' to '||new.status,
      jsonb_build_object('from',old.status,'to',new.status));
  end if;
  return new;
end;
$$;
revoke all on function app_private.audit_copyright_report_event() from public, anon, authenticated;
drop trigger if exists audit_copyright_report_insert on public.copyright_reports;
create trigger audit_copyright_report_insert after insert on public.copyright_reports
for each row execute function app_private.audit_copyright_report_event();
drop trigger if exists audit_copyright_report_status on public.copyright_reports;
create trigger audit_copyright_report_status after update of status on public.copyright_reports
for each row execute function app_private.audit_copyright_report_event();