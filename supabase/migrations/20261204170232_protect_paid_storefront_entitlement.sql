-- A client may edit public identity fields, but never paid entitlement or account role.
revoke update on table public.profiles from anon, authenticated;
revoke update (id, username, display_name, avatar_url, bio, role, storefront_enabled, created_at, updated_at)
on table public.profiles from anon, authenticated;
grant update (username, display_name, avatar_url, bio)
on table public.profiles to authenticated;