-- Keep exact-hash lookups and recent-signature scans bounded as the marketplace grows.
create index if not exists track_audio_fingerprints_sha256_idx
  on public.track_audio_fingerprints(sha256);
create index if not exists track_audio_fingerprints_recent_signature_idx
  on public.track_audio_fingerprints(updated_at desc)
  where spectral_signature is not null;
