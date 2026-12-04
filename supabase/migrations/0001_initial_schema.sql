-- SONIQRA initial schema. Apply with Supabase CLI after linking a project.
create extension if not exists pgcrypto;

create type public.account_role as enum ('listener', 'creator', 'moderator', 'admin');
create type public.track_status as enum ('draft', 'published', 'under_review', 'rejected');
create type public.collab_status as enum ('open', 'in_progress', 'completed', 'cancelled');
create type public.license_tier as enum ('mp3', 'wav', 'premium', 'trackout', 'exclusive', 'custom');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text not null default 'New creator',
  avatar_url text,
  bio text,
  role public.account_role not null default 'listener',
  storefront_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint username_format check (username is null or username ~ '^[a-z0-9_]{3,24}$')
);

-- A normal user must never promote their own account by editing the profile row.
create or replace function public.prevent_profile_role_escalation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    raise exception 'Profile role changes require a trusted administrative operation';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_role
before update on public.profiles
for each row execute function public.prevent_profile_role_escalation();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', 'New creator'));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text,
  genre text,
  bpm integer check (bpm is null or bpm between 30 and 300),
  musical_key text,
  status public.track_status not null default 'draft',
  preview_path text,
  original_path text,
  cover_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.track_licenses (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks(id) on delete cascade,
  tier public.license_tier not null,
  price_cents integer not null check (price_cents >= 0),
  terms text not null,
  delivery_path text,
  is_available boolean not null default true,
  unique (track_id, tier)
);

create table public.collab_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null,
  looking_for text[] not null default '{}',
  status public.collab_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.collab_applications (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.collab_projects(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  status text not null default 'pending' check (status in ('pending','accepted','declined','withdrawn')),
  created_at timestamptz not null default now(),
  unique (project_id, applicant_id)
);

-- Splits are proposals until every participant has explicitly accepted.
create table public.collab_agreements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.collab_projects(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  split_proposal jsonb not null,
  terms text not null,
  all_parties_approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.collab_agreement_approvals (
  agreement_id uuid not null references public.collab_agreements(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  approved_at timestamptz not null default now(),
  primary key (agreement_id, user_id)
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id),
  creator_id uuid not null references public.profiles(id),
  license_id uuid not null references public.track_licenses(id),
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'INR',
  provider_reference text unique,
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','failed','refunded')),
  created_at timestamptz not null default now()
);

create table public.creator_subscriptions (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  plan_code text not null,
  status text not null check (status in ('trialing','active','past_due','cancelled','expired')),
  current_period_end timestamptz,
  provider_reference text unique,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.tracks enable row level security;
alter table public.track_licenses enable row level security;
alter table public.collab_projects enable row level security;
alter table public.collab_applications enable row level security;
alter table public.collab_agreements enable row level security;
alter table public.collab_agreement_approvals enable row level security;
alter table public.purchases enable row level security;
alter table public.creator_subscriptions enable row level security;

create policy "Public profiles are readable" on public.profiles
for select using (true);
create policy "Users update their own profile" on public.profiles
for update using (auth.uid() = id) with check (auth.uid() = id);

create policy "Published tracks are public; creators see their drafts" on public.tracks
for select using (status = 'published' or creator_id = auth.uid());
create policy "Creators insert their own tracks" on public.tracks
for insert with check (creator_id = auth.uid());
create policy "Creators update their own tracks" on public.tracks
for update using (creator_id = auth.uid()) with check (creator_id = auth.uid());
create policy "Creators delete their own tracks" on public.tracks
for delete using (creator_id = auth.uid());

create policy "Licenses for published tracks are public" on public.track_licenses
for select using (exists (
  select 1 from public.tracks t where t.id = track_id and
  (t.status = 'published' or t.creator_id = auth.uid())
));
create policy "Creators manage licenses for own tracks" on public.track_licenses
for all using (exists (
  select 1 from public.tracks t where t.id = track_id and t.creator_id = auth.uid()
)) with check (exists (
  select 1 from public.tracks t where t.id = track_id and t.creator_id = auth.uid()
));

create policy "Open collabs are public" on public.collab_projects
for select using (status = 'open' or owner_id = auth.uid());
create policy "Creators create collab projects" on public.collab_projects
for insert with check (owner_id = auth.uid());
create policy "Owners update collab projects" on public.collab_projects
for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "Owners delete collab projects" on public.collab_projects
for delete using (owner_id = auth.uid());

create policy "Applicants and project owners can view applications" on public.collab_applications
for select using (
  applicant_id = auth.uid() or exists (
    select 1 from public.collab_projects p where p.id = project_id and p.owner_id = auth.uid()
  )
);
create policy "Users apply as themselves" on public.collab_applications
for insert with check (applicant_id = auth.uid() and exists (
  select 1 from public.collab_projects p where p.id = project_id and p.status = 'open'
));
-- Application status changes are reserved for a future trusted RPC so applicants
-- cannot approve themselves or alter an owner's decision.
create policy "Collaboration participants can read agreements" on public.collab_agreements
for select using (
  created_by = auth.uid()
  or exists (
    select 1 from public.collab_projects p where p.id = project_id and p.owner_id = auth.uid()
  )
  or exists (
    select 1 from public.collab_applications ca
    where ca.project_id = project_id
      and ca.applicant_id = auth.uid()
      and ca.status = 'accepted'
  )
);
create policy "Project owner creates agreement proposals" on public.collab_agreements
for insert with check (created_by = auth.uid() and exists (
  select 1 from public.collab_projects p where p.id = project_id and p.owner_id = auth.uid()
));
create policy "Participants can read their approvals" on public.collab_agreement_approvals
for select using (user_id = auth.uid() or exists (
  select 1 from public.collab_agreements a
  join public.collab_projects p on p.id = a.project_id
  where a.id = agreement_id and p.owner_id = auth.uid()
));
create policy "Project participants approve as themselves" on public.collab_agreement_approvals
for insert with check (
  user_id = auth.uid() and exists (
    select 1
    from public.collab_agreements a
    join public.collab_projects p on p.id = a.project_id
    where a.id = agreement_id
      and a.all_parties_approved = false
      and (
        p.owner_id = auth.uid()
        or exists (
          select 1 from public.collab_applications ca
          where ca.project_id = p.id
            and ca.applicant_id = auth.uid()
            and ca.status = 'accepted'
        )
      )
  )
);

create policy "Buyers and creators can view purchases" on public.purchases
for select using (buyer_id = auth.uid() or creator_id = auth.uid());
-- Purchase creation and payment-status changes are server-only, after verified payment webhooks.

create policy "Creators can view their subscription" on public.creator_subscriptions
for select using (creator_id = auth.uid());
-- Subscription writes are server-only after provider webhook verification.

-- Private originals: use short-lived signed URLs generated by a trusted server function.
insert into storage.buckets (id, name, public)
values ('track-originals', 'track-originals', false)
on conflict (id) do nothing;

create policy "Creators upload originals into their own folder" on storage.objects
for insert with check (
  bucket_id = 'track-originals' and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "Creators read their own originals" on storage.objects
for select using (
  bucket_id = 'track-originals' and (storage.foldername(name))[1] = auth.uid()::text
);
create policy "Creators delete their own originals" on storage.objects
for delete using (
  bucket_id = 'track-originals' and (storage.foldername(name))[1] = auth.uid()::text
);
