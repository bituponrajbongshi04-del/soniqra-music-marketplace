-- Secure administrator-only member role management.
-- Public RPC is invoker-only; the privileged implementation remains in app_private.
-- The trigger permits role changes only while the private RPC has established an
-- administrator-verified, transaction-local guard.

create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    if new.role is distinct from old.role then
      if pg_catalog.current_setting('app.admin_role_change', true) is distinct from 'on'
         or not exists (
           select 1 from public.profiles p
           where p.id = auth.uid()
             and p.role = 'admin'::public.account_role
         ) then
        raise exception 'Profile role changes require an authorized administrator operation';
      end if;
    end if;
    if new.storefront_enabled is distinct from old.storefront_enabled then
      raise exception 'Storefront access requires a verified subscription operation';
    end if;
  end if;
  return new;
end;
$$;

create or replace function app_private.admin_set_member_role(
  p_user_id uuid,
  p_role public.account_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_actor_role public.account_role;
  v_target_role public.account_role;
begin
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  select p.role into v_actor_role
  from public.profiles p
  where p.id = v_actor;

  if v_actor_role is distinct from 'admin'::public.account_role then
    raise exception 'Only the primary administrator can manage member roles';
  end if;

  if p_user_id is null or p_role is null then
    raise exception 'A member and a valid role are required';
  end if;

  if p_role not in ('listener'::public.account_role, 'creator'::public.account_role, 'moderator'::public.account_role) then
    raise exception 'This panel can assign Listener, Creator or Moderator only';
  end if;

  if p_user_id = v_actor then
    raise exception 'You cannot change your own administrator role';
  end if;

  select p.role into v_target_role
  from public.profiles p
  where p.id = p_user_id
  for update;

  if not found then
    raise exception 'Member account was not found';
  end if;

  if v_target_role = 'admin'::public.account_role then
    raise exception 'Administrator accounts cannot be changed from member management';
  end if;

  if v_target_role = p_role then
    return;
  end if;

  perform pg_catalog.set_config('app.admin_role_change', 'on', true);
  update public.profiles
  set role = p_role, updated_at = pg_catalog.now()
  where id = p_user_id;
  perform pg_catalog.set_config('app.admin_role_change', 'off', true);
end;
$$;

revoke all on function app_private.admin_set_member_role(uuid, public.account_role) from public, anon, authenticated;
grant usage on schema app_private to authenticated;
grant execute on function app_private.admin_set_member_role(uuid, public.account_role) to authenticated;

create or replace function public.admin_set_member_role(
  p_user_id uuid,
  p_role public.account_role
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select app_private.admin_set_member_role(p_user_id, p_role);
$$;

revoke all on function public.admin_set_member_role(uuid, public.account_role) from public, anon;
grant execute on function public.admin_set_member_role(uuid, public.account_role) to authenticated;