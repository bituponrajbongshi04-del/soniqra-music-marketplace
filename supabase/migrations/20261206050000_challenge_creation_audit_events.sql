create or replace function app_private.audit_challenge_contest_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_actor uuid;
  v_id uuid;
  v_title text;
  v_event text;
  v_summary text;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_id := (v_row->>'id')::uuid;
  v_title := coalesce(v_row->>'title','(untitled)');
  v_actor := coalesce(auth.uid(), (v_row->>'created_by')::uuid);
  v_event := 'challenge_contest.' || lower(tg_op);
  v_summary := case
    when tg_op = 'INSERT' then 'Challenge draft created: ' || v_title
    else 'Challenge deleted: ' || v_title
  end;
  insert into public.platform_audit_events(actor_id,event_type,entity_type,entity_id,summary,details)
  values (v_actor,v_event,'challenge_contests',v_id,v_summary,
    jsonb_build_object('title',v_title,'status',v_row->>'status','operation',tg_op));
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function app_private.audit_challenge_contest_lifecycle() from public, anon, authenticated;
drop trigger if exists audit_challenge_contest_lifecycle on public.challenge_contests;
create trigger audit_challenge_contest_lifecycle
after insert or delete on public.challenge_contests
for each row execute function app_private.audit_challenge_contest_lifecycle();

create or replace function app_private.audit_challenge_submission_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.platform_audit_events(actor_id,event_type,entity_type,entity_id,summary,details)
  values (new.creator_id,'challenge_submission.submitted','challenge_submissions',new.id,
    'A creator submitted an entry for challenge review',
    jsonb_build_object('contest_id',new.contest_id,'track_id',new.track_id,'status',new.status));
  return new;
end;
$$;
revoke all on function app_private.audit_challenge_submission_created() from public, anon, authenticated;
drop trigger if exists audit_challenge_submission_created on public.challenge_submissions;
create trigger audit_challenge_submission_created
after insert on public.challenge_submissions
for each row execute function app_private.audit_challenge_submission_created();