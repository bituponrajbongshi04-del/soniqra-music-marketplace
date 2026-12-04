-- Prevent creators from self-publishing tracks. Only trusted moderation roles may publish.
create or replace function public.guard_creator_track_publication()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if auth.uid() is not null
     and new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from 'published')
     and not exists (
       select 1 from public.profiles p
       where p.id = auth.uid()
         and p.role in ('moderator'::public.account_role, 'admin'::public.account_role)
     ) then
    raise exception 'Tracks can only be published after moderator review';
  end if;
  return new;
end;
$function$;

drop trigger if exists tracks_guard_publication on public.tracks;
create trigger tracks_guard_publication
before insert or update of status on public.tracks
for each row execute function public.guard_creator_track_publication();

-- Applicants cannot set their own application to accepted/declined on insert.
create or replace function public.guard_new_collab_application_status()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if auth.uid() is not null and new.status <> 'pending' then
    raise exception 'New collaboration applications must start as pending';
  end if;
  return new;
end;
$function$;

drop trigger if exists collab_applications_start_pending on public.collab_applications;
create trigger collab_applications_start_pending
before insert on public.collab_applications
for each row execute function public.guard_new_collab_application_status();

-- Agreement proposals are not final until the approval RPC records each participant.
create or replace function public.guard_collab_agreement_initial_approval()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if auth.uid() is not null and new.all_parties_approved then
    raise exception 'All participants must approve the agreement individually';
  end if;
  return new;
end;
$function$;

drop trigger if exists collab_agreements_require_participant_approval on public.collab_agreements;
create trigger collab_agreements_require_participant_approval
before insert on public.collab_agreements
for each row execute function public.guard_collab_agreement_initial_approval();

revoke all on function public.guard_creator_track_publication() from public, anon, authenticated;
revoke all on function public.guard_new_collab_application_status() from public, anon, authenticated;
revoke all on function public.guard_collab_agreement_initial_approval() from public, anon, authenticated;