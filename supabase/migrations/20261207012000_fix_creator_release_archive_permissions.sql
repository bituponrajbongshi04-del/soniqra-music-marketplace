-- Allow creators to archive their own releases without broadening metadata update privileges.
grant update (archived_at) on public.tracks to authenticated;

create or replace function public.archive_creator_track(p_track_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_archived_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  update public.tracks
     set archived_at = pg_catalog.now(),
         status = 'draft'
   where id = p_track_id
     and creator_id = auth.uid()
     and archived_at is null
  returning id into v_archived_id;

  if v_archived_id is null then
    return false;
  end if;

  update public.track_licenses
     set is_available = false
   where track_id = v_archived_id;

  return true;
end;
$$;

revoke all on function public.archive_creator_track(uuid) from public, anon;
grant execute on function public.archive_creator_track(uuid) to authenticated;