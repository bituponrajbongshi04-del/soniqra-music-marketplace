-- Allow creators to edit only safe release metadata and artwork.
-- Existing RLS policy restricts updates to the creator's own tracks.
revoke update on table public.tracks from authenticated;
grant update (title, description, genre, bpm, musical_key, cover_path, status)
on table public.tracks to authenticated;
