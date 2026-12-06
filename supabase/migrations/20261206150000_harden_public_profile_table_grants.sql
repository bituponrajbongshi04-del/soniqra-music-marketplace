-- Tighten explicit Data API grants for public profile features.
revoke all on public.profile_follows from public, anon, authenticated;
grant select on public.profile_follows to anon, authenticated;
grant insert, delete on public.profile_follows to authenticated;

revoke all on public.profile_public_stats from public, anon, authenticated;
grant select on public.profile_public_stats to anon, authenticated;

revoke all on public.track_plays from public, anon, authenticated;
grant select, insert on public.track_plays to authenticated;

-- Saved tracks are readable publicly only when the owning profile opted in.
revoke all on public.saved_tracks from public, anon, authenticated;
grant select on public.saved_tracks to anon, authenticated;
grant insert, delete on public.saved_tracks to authenticated;
