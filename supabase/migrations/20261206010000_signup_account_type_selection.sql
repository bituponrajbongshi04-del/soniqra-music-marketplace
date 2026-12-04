-- Allow self-service account type selection while keeping privileged roles protected.
-- Only creator/listener are accepted from signup metadata; moderator/admin cannot be self-selected.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'requested_role', 'listener');
  if requested_role not in ('creator', 'listener') then
    requested_role := 'listener';
  end if;

  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', 'New creator'),
    requested_role::public.account_role
  );
  return new;
end;
$function$;

-- Convert the already-created test account requested for creator testing.
update public.profiles p
set role = 'creator'::public.account_role, updated_at = now()
from auth.users u
where u.id = p.id
  and lower(u.email) = 'rameshkalita04@gmail.com'
  and p.role = 'listener';
