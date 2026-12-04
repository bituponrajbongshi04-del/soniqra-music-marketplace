-- Creator storefront customization, subscription-gated at the database layer.
create table if not exists public.creator_storefronts (
  creator_id uuid primary key references public.profiles(id) on delete cascade,
  tagline text not null default '',
  banner_url text,
  accent_color text not null default '#a991ff',
  featured_track_ids uuid[] not null default '{}'::uuid[],
  social_links jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint creator_storefronts_tagline_length check (char_length(tagline) <= 160),
  constraint creator_storefronts_banner_https check (banner_url is null or banner_url ~ '^https://'),
  constraint creator_storefronts_accent_hex check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  constraint creator_storefronts_social_object check (jsonb_typeof(social_links) = 'object')
);
create index if not exists creator_storefronts_featured_idx on public.creator_storefronts using gin(featured_track_ids);
alter table public.creator_storefronts enable row level security;
revoke all on public.creator_storefronts from anon, authenticated;
grant select on public.creator_storefronts to anon, authenticated;
grant insert, update, delete on public.creator_storefronts to authenticated;
drop policy if exists "Public can view active creator storefronts" on public.creator_storefronts;
create policy "Public can view active creator storefronts"
on public.creator_storefronts for select to anon, authenticated
using (
  creator_id = (select auth.uid())
  or exists (
    select 1 from public.profiles p
    where p.id = creator_storefronts.creator_id and p.storefront_enabled = true
  )
);
drop policy if exists "Creators manage own active storefront" on public.creator_storefronts;
create policy "Creators manage own active storefront"
on public.creator_storefronts for all to authenticated
using (
  creator_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = creator_storefronts.creator_id and p.storefront_enabled = true)
)
with check (
  creator_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = creator_storefronts.creator_id and p.storefront_enabled = true)
);

-- Keep storefront reads and edits tied to a genuinely current subscription,
-- not only to a cached profile flag that may outlive a billing period.
create or replace function app_private.has_active_creator_subscription(target_creator_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.creator_subscriptions s
    where s.creator_id = target_creator_id
      and (
        (s.status = 'active' and (s.current_period_end is null or s.current_period_end > now()))
        or (s.status = 'trialing' and s.current_period_end > now())
      )
  );
$$;
grant usage on schema app_private to anon, authenticated;
revoke all on function app_private.has_active_creator_subscription(uuid) from public;
grant execute on function app_private.has_active_creator_subscription(uuid) to anon, authenticated;
drop policy if exists "Public can view active creator storefronts" on public.creator_storefronts;
create policy "Public can view active creator storefronts"
on public.creator_storefronts for select to anon, authenticated
using (creator_id = (select auth.uid()) or app_private.has_active_creator_subscription(creator_id));
drop policy if exists "Creators manage own active storefront" on public.creator_storefronts;
create policy "Creators manage own active storefront"
on public.creator_storefronts for all to authenticated
using (creator_id = (select auth.uid()) and app_private.has_active_creator_subscription(creator_id))
with check (creator_id = (select auth.uid()) and app_private.has_active_creator_subscription(creator_id));
