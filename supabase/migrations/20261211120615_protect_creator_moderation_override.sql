-- Prevent creators from changing their own per-account moderation override.
-- Admins retain access to manage this setting from Admin Operations.
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  is_self_creator_upgrade boolean;
  is_admin_actor boolean;
begin
  is_admin_actor := exists(
    select 1 from public.profiles actor
    where actor.id = auth.uid()
      and actor.role = 'admin'::public.account_role
  );

  if new.role is distinct from old.role then
    is_self_creator_upgrade := auth.uid() = old.id
      and old.role = 'listener'::public.account_role
      and new.role = 'creator'::public.account_role
      and new.creator_type in ('artist','producer');
    if auth.uid() is not null and not is_self_creator_upgrade and not is_admin_actor then
      raise exception 'Only an administrator can assign privileged account roles'
        using errcode='42501';
    end if;
  end if;

  if new.is_verified is distinct from old.is_verified
     and auth.uid() is not null and not is_admin_actor then
    raise exception 'Only a platform administrator can verify creators'
      using errcode='42501';
  end if;

  if new.account_status is distinct from old.account_status
     and auth.uid() is not null and not is_admin_actor then
    raise exception 'Only a platform administrator can change account access'
      using errcode='42501';
  end if;

  if new.account_status_reason is distinct from old.account_status_reason
     and auth.uid() is not null and not is_admin_actor then
    raise exception 'Only a platform administrator can change account access notes'
      using errcode='42501';
  end if;

  if new.account_status_updated_at is distinct from old.account_status_updated_at
     and auth.uid() is not null and not is_admin_actor then
    raise exception 'Only a platform administrator can change account access timestamps'
      using errcode='42501';
  end if;

  if new.moderation_override is distinct from old.moderation_override
     and auth.uid() is not null and not is_admin_actor then
    raise exception 'Only a platform administrator can change creator moderation overrides'
      using errcode='42501';
  end if;

  return new;
end;
$function$;
