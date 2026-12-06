-- Ensure every listener and creator receives a stable public profile URL.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_name text;
  generated_username text;
begin
  base_name := left(
    regexp_replace(
      lower(coalesce(new.raw_user_meta_data ->> 'username', new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1), 'listener')),
      '[^a-z0-9_]+', '_', 'g'
    ),
    18
  );
  if length(base_name) < 3 then base_name := 'user'; end if;
  generated_username := base_name || '_' || substr(replace(new.id::text, '-', ''), 1, 5);

  insert into public.profiles (id, display_name, username)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1), 'New listener'),
    generated_username
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Backfill older accounts without changing any existing public usernames.
update public.profiles p
set username = left(
  regexp_replace(lower(coalesce(p.display_name, split_part(u.email, '@', 1), 'listener')), '[^a-z0-9_]+', '_', 'g'),
  18
) || '_' || substr(replace(p.id::text, '-', ''), 1, 5)
from auth.users u
where u.id = p.id and p.username is null;

