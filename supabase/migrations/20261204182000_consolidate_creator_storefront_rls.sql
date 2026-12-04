-- Keep storefront SELECT authorization in one policy and avoid overlapping permissive policies.
-- Creators can only mutate their own storefront while their paid entitlement is active.

drop policy if exists "Creators manage own active storefront" on public.creator_storefronts;

create policy "Creators insert own active storefront"
on public.creator_storefronts
for insert
to authenticated
with check (
  creator_id = (select auth.uid())
  and app_private.has_active_creator_subscription(creator_id)
);

create policy "Creators update own active storefront"
on public.creator_storefronts
for update
to authenticated
using (
  creator_id = (select auth.uid())
  and app_private.has_active_creator_subscription(creator_id)
)
with check (
  creator_id = (select auth.uid())
  and app_private.has_active_creator_subscription(creator_id)
);

create policy "Creators delete own active storefront"
on public.creator_storefronts
for delete
to authenticated
using (
  creator_id = (select auth.uid())
  and app_private.has_active_creator_subscription(creator_id)
);
