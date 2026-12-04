create or replace function public.guard_creator_track_publication()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_status_transition boolean := false;
begin
  if auth.uid() is null or new.status <> 'published' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_status_transition := true;
  else
    v_status_transition := old.status is distinct from 'published';
  end if;

  if v_status_transition and not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role in ('moderator'::public.account_role, 'admin'::public.account_role)
  ) then
    raise exception 'Tracks can only be published after moderator review';
  end if;

  return new;
end;
$function$;

revoke all on function public.guard_creator_track_publication() from public, anon, authenticated;