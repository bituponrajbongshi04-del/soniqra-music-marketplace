-- Keep the user-facing approval RPC invoker-scoped.
-- A trigger performs the aggregate status update after RLS validates the caller's insert.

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

create or replace function public.refresh_collab_agreement_approval_state()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_project_id uuid;
  v_owner_id uuid;
  v_required_count integer;
  v_approved_count integer;
begin
  select a.project_id, p.owner_id
    into v_project_id, v_owner_id
  from public.collab_agreements a
  join public.collab_projects p on p.id = a.project_id
  where a.id = new.agreement_id;

  if v_project_id is null then
    return new;
  end if;

  select count(*) into v_required_count
  from (
    select v_owner_id as user_id
    union
    select ca.applicant_id
    from public.collab_applications ca
    where ca.project_id = v_project_id
      and ca.status = 'accepted'
  ) participants;

  select count(*) into v_approved_count
  from public.collab_agreement_approvals aa
  where aa.agreement_id = new.agreement_id
    and aa.user_id in (
      select v_owner_id
      union
      select ca.applicant_id
      from public.collab_applications ca
      where ca.project_id = v_project_id
        and ca.status = 'accepted'
    );

  if v_required_count > 0 and v_approved_count = v_required_count then
    update public.collab_agreements
    set all_parties_approved = true
    where id = new.agreement_id
      and all_parties_approved = false;
  end if;

  return new;
end;
$function$;

revoke all on function public.refresh_collab_agreement_approval_state() from public, anon, authenticated;

drop trigger if exists collab_approval_refresh_agreement on public.collab_agreement_approvals;
create trigger collab_approval_refresh_agreement
after insert on public.collab_agreement_approvals
for each row execute function public.refresh_collab_agreement_approval_state();

-- Reconcile agreements whose required participants had already approved.
update public.collab_agreements a
set all_parties_approved = true
from public.collab_projects p
where p.id = a.project_id
  and a.all_parties_approved = false
  and (
    select count(*) from (
      select p.owner_id as user_id
      union
      select ca.applicant_id
      from public.collab_applications ca
      where ca.project_id = p.id and ca.status = 'accepted'
    ) participants
  ) > 0
  and (
    select count(*) from public.collab_agreement_approvals aa
    where aa.agreement_id = a.id
      and aa.user_id in (
        select p.owner_id
        union
        select ca.applicant_id
        from public.collab_applications ca
        where ca.project_id = p.id and ca.status = 'accepted'
      )
  ) = (
    select count(*) from (
      select p.owner_id as user_id
      union
      select ca.applicant_id
      from public.collab_applications ca
      where ca.project_id = p.id and ca.status = 'accepted'
    ) participants
  );