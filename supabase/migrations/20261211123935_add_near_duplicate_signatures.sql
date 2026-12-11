-- Store compact spectral signatures for acoustic near-duplicate checks within the Soniqra catalogue.
alter table public.track_audio_fingerprints
  add column if not exists spectral_signature jsonb;
alter table public.track_audio_fingerprints
  drop constraint if exists track_audio_fingerprints_spectral_signature_check;
alter table public.track_audio_fingerprints
  add constraint track_audio_fingerprints_spectral_signature_check
  check (spectral_signature is null or jsonb_typeof(spectral_signature) = 'array');

alter table public.track_integrity_findings
  drop constraint if exists track_integrity_findings_finding_type_check;
alter table public.track_integrity_findings
  add constraint track_integrity_findings_finding_type_check
  check (finding_type in ('exact_duplicate','near_duplicate','sample_overlap','ai_signal','metadata_risk'));

create or replace function app_private.submit_track_release(p_track_id uuid)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
 v_actor uuid := auth.uid();
 v_track public.tracks%rowtype;
 v_moderation boolean;
 v_ai boolean;
 v_creator_override boolean;
 v_screen_status text;
 v_force_review boolean := false;
 v_target public.track_status;
begin
 if v_actor is null then raise exception 'Sign in is required to submit a release' using errcode='42501'; end if;
 if not exists(select 1 from public.profiles p where p.id=v_actor and p.role='creator'::public.account_role and p.account_status='active') then
  raise exception 'An active creator account is required to submit releases' using errcode='42501';
 end if;
 select moderation_enabled,ai_detection_enabled into v_moderation,v_ai from app_private.platform_release_controls where singleton=true;
 if v_moderation is null or v_ai is null then raise exception 'Platform release controls are unavailable'; end if;
 select moderation_override into v_creator_override from public.profiles where id=v_actor;
 select * into v_track from public.tracks where id=p_track_id and creator_id=v_actor for update;
 if not found then raise exception 'This release does not belong to your account'; end if;
 if v_track.status not in ('draft'::public.track_status,'rejected'::public.track_status) then raise exception 'Only a draft or rejected release can be submitted'; end if;
 select s.status into v_screen_status from public.track_ai_screenings s where s.track_id=p_track_id;
 if v_ai and v_screen_status is distinct from 'clear' and v_screen_status is distinct from 'flagged' then
  raise exception 'AI audio screening must complete before submission. Current status: %',coalesce(v_screen_status,'not_scanned') using errcode='23514';
 end if;
 v_force_review := coalesce(v_screen_status='flagged',false)
  or exists(select 1 from public.track_integrity_findings f where f.track_id=p_track_id and f.finding_type in ('exact_duplicate','near_duplicate','sample_overlap') and f.review_status='open');
 v_target := case when coalesce(v_creator_override,v_moderation) or v_force_review then 'under_review'::public.track_status else 'published'::public.track_status end;
 update public.tracks set status=v_target,updated_at=pg_catalog.now() where id=p_track_id and creator_id=v_actor;
 return v_target::text;
end;
$function$;
