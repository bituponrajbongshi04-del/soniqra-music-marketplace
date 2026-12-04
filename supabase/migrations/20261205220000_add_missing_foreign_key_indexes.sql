-- Cover the remaining foreign-key columns reported by the database linter.
-- Existing composite indexes already cover the other foreign keys on these tables.
create index if not exists challenge_contests_created_by_idx on public.challenge_contests (created_by);
create index if not exists challenge_submissions_creator_id_idx on public.challenge_submissions (creator_id);
create index if not exists challenge_submissions_reviewed_by_idx on public.challenge_submissions (reviewed_by);
create index if not exists challenge_submissions_track_id_idx on public.challenge_submissions (track_id);
create index if not exists challenge_votes_submission_id_idx on public.challenge_votes (submission_id);
create index if not exists challenge_votes_voter_id_idx on public.challenge_votes (voter_id);
create index if not exists collab_files_uploaded_by_idx on public.collab_files (uploaded_by);
create index if not exists collab_messages_sender_id_idx on public.collab_messages (sender_id);
create index if not exists collab_milestones_created_by_idx on public.collab_milestones (created_by);
create index if not exists copyright_reports_reporter_id_idx on public.copyright_reports (reporter_id);
create index if not exists copyright_reports_reviewed_by_idx on public.copyright_reports (reviewed_by);
create index if not exists platform_audit_events_actor_id_idx on public.platform_audit_events (actor_id);
create index if not exists track_metadata_revisions_changed_by_idx on public.track_metadata_revisions (changed_by);
create index if not exists track_review_decisions_reviewed_by_idx on public.track_review_decisions (reviewed_by);
