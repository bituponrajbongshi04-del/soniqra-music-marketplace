-- Integrity signals for exact audio re-uploads and human moderation.
create table if not exists public.track_audio_fingerprints (
  track_id uuid primary key references public.tracks(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  byte_size bigint not null check (byte_size > 0),
  updated_at timestamptz not null default now()
);
alter table public.track_audio_fingerprints enable row level security;
revoke all on public.track_audio_fingerprints from anon, authenticated;

create table if not exists public.track_integrity_findings (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  finding_type text not null check (finding_type in ('exact_duplicate','sample_overlap','ai_signal','metadata_risk')),
  severity text not null default 'review' check (severity in ('info','review','high')),
  confidence numeric(5,4) check (confidence is null or (confidence >= 0 and confidence <= 1)),
  matched_track_id uuid references public.tracks(id) on delete set null,
  evidence jsonb not null default '{}'::jsonb,
  review_status text not null default 'open' check (review_status in ('open','confirmed','dismissed','resolved')),
  review_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(track_id,finding_type,matched_track_id)
);
create index if not exists track_integrity_findings_track_idx on public.track_integrity_findings(track_id,created_at desc);
create index if not exists track_integrity_findings_open_idx on public.track_integrity_findings(review_status,created_at desc) where review_status='open';
alter table public.track_integrity_findings enable row level security;
revoke all on public.track_integrity_findings from anon;
grant select, update on public.track_integrity_findings to authenticated;

drop policy if exists "Creators and staff read integrity findings" on public.track_integrity_findings;
create policy "Creators and staff read integrity findings"
on public.track_integrity_findings for select to authenticated
using (
  creator_id = (select auth.uid())
  or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('admin'::public.account_role,'moderator'::public.account_role))
);
drop policy if exists "Only staff review integrity findings" on public.track_integrity_findings;
create policy "Only staff review integrity findings"
on public.track_integrity_findings for update to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('admin'::public.account_role,'moderator'::public.account_role)))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('admin'::public.account_role,'moderator'::public.account_role)));

-- A flagged AI signal or an exact duplicate must always reach a human queue,
-- even if platform-wide automatic moderation is disabled.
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
 if v_actor is null then
  raise exception 'Sign in is required to submit a release' using errcode='42501';
 end if;
 if not exists(
  select 1 from public.profiles p
  where p.id=v_actor and p.role='creator'::public.account_role and p.account_status='active'
 ) then
  raise exception 'An active creator account is required to submit releases' using errcode='42501';
 end if;

 select moderation_enabled,ai_detection_enabled
 into v_moderation,v_ai
 from app_private.platform_release_controls where singleton=true;
 if v_moderation is null or v_ai is null then
  raise exception 'Platform release controls are unavailable';
 end if;

 select moderation_override into v_creator_override
 from public.profiles where id=v_actor;

 select * into v_track
 from public.tracks
 where id=p_track_id and creator_id=v_actor
 for update;
 if not found then raise exception 'This release does not belong to your account'; end if;
 if v_track.status not in ('draft'::public.track_status,'rejected'::public.track_status) then
  raise exception 'Only a draft or rejected release can be submitted';
 end if;

 select s.status into v_screen_status
 from public.track_ai_screenings s where s.track_id=p_track_id;

 if v_ai and v_screen_status is distinct from 'clear' and v_screen_status is distinct from 'flagged' then
  raise exception 'AI audio screening must complete before submission. Current status: %',
   coalesce(v_screen_status,'not_scanned') using errcode='23514';
 end if;

 v_force_review := coalesce(v_screen_status='flagged',false)
  or exists(
   select 1 from public.track_integrity_findings f
   where f.track_id=p_track_id and f.finding_type in ('exact_duplicate','sample_overlap')
     and f.review_status='open'
  );

 v_target := case
  when coalesce(v_creator_override,v_moderation) or v_force_review
   then 'under_review'::public.track_status
  else 'published'::public.track_status
 end;

 update public.tracks set status=v_target,updated_at=pg_catalog.now()
 where id=p_track_id and creator_id=v_actor;
 return v_target::text;
end;
$function$;
