-- Restrict client inserts to fields the user is allowed to supply.
revoke insert on public.copyright_reports from authenticated;
grant insert (reporter_id, track_id, rights_holder_name, contact_email, claim_type, description, evidence_url)
on public.copyright_reports to authenticated;

revoke insert on public.collab_files from authenticated;
grant insert (project_id, uploaded_by, object_path, file_name, mime_type, file_size, revision_group_id, revision_notes)
on public.collab_files to authenticated;
