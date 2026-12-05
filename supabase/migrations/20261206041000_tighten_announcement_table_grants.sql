revoke all on table public.platform_announcements from public, anon, authenticated;
grant select on table public.platform_announcements to anon, authenticated;
grant insert, delete on table public.platform_announcements to authenticated;
grant update (title, body, severity, is_active, starts_at, ends_at, updated_at)
on table public.platform_announcements to authenticated;