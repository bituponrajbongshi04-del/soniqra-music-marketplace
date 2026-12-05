create or replace function app_private.guard_challenge_status_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_role public.account_role;
begin
  if new.created_by is distinct from old.created_by then
    raise exception 'Challenge ownership cannot be changed';
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  select p.role into v_actor_role
  from public.profiles p
  where p.id = auth.uid();

  if v_actor_role not in ('admin'::public.account_role, 'moderator'::public.account_role) then
    raise exception 'Only authorized staff can change challenge status';
  end if;

  if new.status = 'open' then
    if old.status <> 'draft' then
      raise exception 'Only a draft challenge can be opened';
    end if;
    if new.ends_at <= now() then
      raise exception 'Submission deadline must be in the future before opening entries';
    end if;
  elsif new.status = 'voting' then
    if old.status <> 'open' then
      raise exception 'Only an open challenge can move to voting';
    end if;
    if now() <= new.ends_at then
      raise exception 'Voting can begin only after submissions close';
    end if;
    if now() > new.voting_ends_at then
      raise exception 'The voting deadline has already passed';
    end if;
  elsif new.status = 'completed' then
    if old.status <> 'voting' then
      raise exception 'Only a voting challenge can be completed';
    end if;
    if now() <= new.voting_ends_at then
      raise exception 'A challenge can be completed only after voting closes';
    end if;
  elsif new.status = 'cancelled' then
    if old.status not in ('draft', 'open', 'voting') then
      raise exception 'This challenge can no longer be cancelled';
    end if;
  else
    raise exception 'Unsupported challenge status transition';
  end if;

  return new;
end;
$$;

revoke all on function app_private.guard_challenge_status_transition() from public, anon, authenticated;

drop trigger if exists guard_challenge_status_transition on public.challenge_contests;
create trigger guard_challenge_status_transition
before update of status, created_by on public.challenge_contests
for each row execute function app_private.guard_challenge_status_transition();