-- The RPC is invoker-scoped; RLS validates participant identity on the approval insert.
create or replace function public.approve_collab_agreement(p_agreement_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'Sign in is required to approve an agreement';
  end if;

  insert into public.collab_agreement_approvals (agreement_id, user_id)
  values (p_agreement_id, auth.uid())
  on conflict (agreement_id, user_id) do nothing;
end;
$function$;

revoke all on function public.approve_collab_agreement(uuid) from public, anon;
grant execute on function public.approve_collab_agreement(uuid) to authenticated;