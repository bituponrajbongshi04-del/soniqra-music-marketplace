-- Admin-only, privacy-preserving view of transactional email delivery health.
create or replace function app_private.admin_email_delivery_overview()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'::public.account_role
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'counts', jsonb_build_object(
      'pending', (select count(*) from public.email_outbox where status = 'pending'),
      'sending', (select count(*) from public.email_outbox where status = 'sending'),
      'sent', (select count(*) from public.email_outbox where status = 'sent'),
      'failed', (select count(*) from public.email_outbox where status = 'failed'),
      'total', (select count(*) from public.email_outbox)
    ),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'status', q.status, 'attempts', q.attempts,
        'last_error', left(q.last_error, 300), 'created_at', q.created_at,
        'sent_at', q.sent_at, 'title', n.title, 'type', n.type
      ) order by q.created_at desc)
      from (
        select id, notification_id, status, attempts, last_error, created_at, sent_at
        from public.email_outbox order by created_at desc limit 20
      ) q
      left join public.notifications n on n.id = q.notification_id
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function app_private.admin_email_delivery_overview() from public, anon;
grant usage on schema app_private to authenticated;
grant execute on function app_private.admin_email_delivery_overview() to authenticated;

create or replace function public.admin_email_delivery_overview()
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select app_private.admin_email_delivery_overview(); $$;
revoke all on function public.admin_email_delivery_overview() from public, anon;
grant execute on function public.admin_email_delivery_overview() to authenticated;
