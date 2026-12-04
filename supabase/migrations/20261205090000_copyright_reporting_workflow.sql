-- Copyright reporting and moderator review workflow.
create table if not exists public.copyright_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  rights_holder_name text not null check (char_length(trim(rights_holder_name)) between 2 and 160),
  contact_email text check (contact_email is null or char_length(contact_email) <= 254),
  claim_type text not null check (claim_type in ('unauthorized_upload','sample_or_interpolation','license_violation','impersonation','other')),
  description text not null check (char_length(trim(description)) between 30 and 4000),
  evidence_url text check (evidence_url is null or (evidence_url like 'https://%' and char_length(evidence_url) <= 2048)),
  status text not null default 'pending' check (status in ('pending','reviewing','resolved','rejected')),
  review_notes text check (review_notes is null or char_length(review_notes) <= 2000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists copyright_reports_track_created_idx on public.copyright_reports(track_id, created_at desc);
create index if not exists copyright_reports_status_created_idx on public.copyright_reports(status, created_at asc);
alter table public.copyright_reports enable row level security;
revoke all on public.copyright_reports from anon, authenticated;
grant select, insert on public.copyright_reports to authenticated;
grant update (status, review_notes, reviewed_by, reviewed_at) on public.copyright_reports to authenticated;

drop policy if exists "Reporters and moderators view copyright reports" on public.copyright_reports;
create policy "Reporters and moderators view copyright reports"
on public.copyright_reports for select to authenticated
using (
  reporter_id = (select auth.uid())
  or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('moderator'::public.account_role,'admin'::public.account_role))
);

drop policy if exists "Authenticated users submit copyright reports" on public.copyright_reports;
create policy "Authenticated users submit copyright reports"
on public.copyright_reports for insert to authenticated
with check (
  reporter_id = (select auth.uid())
  and exists (select 1 from public.tracks t where t.id = track_id and t.status = 'published')
);

drop policy if exists "Moderators review copyright reports" on public.copyright_reports;
create policy "Moderators review copyright reports"
on public.copyright_reports for update to authenticated
using (
  reporter_id <> (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('moderator'::public.account_role,'admin'::public.account_role))
)
with check (
  reporter_id <> (select auth.uid())
  and reviewed_by = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('moderator'::public.account_role,'admin'::public.account_role))
);
