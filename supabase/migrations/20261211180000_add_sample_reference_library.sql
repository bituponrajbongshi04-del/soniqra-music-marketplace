-- Curated, rights-holder-approved reference fingerprints. Raw reference audio is never stored.
create table if not exists public.sample_reference_library (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 2 and 140),
  rights_holder text not null check (length(trim(rights_holder)) between 2 and 140),
  source_note text,
  fingerprint jsonb not null check (jsonb_typeof(fingerprint) = 'array'),
  duration_seconds numeric(7,2) not null check (duration_seconds >= 2.56 and duration_seconds <= 30),
  active boolean not null default true,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists sample_reference_library_active_idx
  on public.sample_reference_library(active,created_at desc);
alter table public.sample_reference_library enable row level security;
revoke all on public.sample_reference_library from anon;
grant select on public.sample_reference_library to authenticated;
grant insert,update,delete on public.sample_reference_library to authenticated;

drop policy if exists "Creators read active sample references" on public.sample_reference_library;
create policy "Creators read active sample references"
on public.sample_reference_library for select to authenticated
using (
 active=true or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role)
);
drop policy if exists "Only admins manage sample references" on public.sample_reference_library;
create policy "Only admins manage sample references"
on public.sample_reference_library for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.account_role));
