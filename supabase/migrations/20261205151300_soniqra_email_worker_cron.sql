-- Invoke the email outbox worker every minute using Vault-held project configuration.
create extension if not exists pg_net;

do $$
begin
 if not exists(select 1 from vault.secrets where name='soniqra_email_project_url') then
  perform vault.create_secret('https://uunsupwhrkrwkihotuba.supabase.co','soniqra_email_project_url','SONIQRA project URL for email worker');
 end if;
 if not exists(select 1 from vault.secrets where name='soniqra_email_publishable_key') then
  perform vault.create_secret('sb_publishable_lCQI3Ryx1Dg3aiV9vznXfQ_R6Ax08-n','soniqra_email_publishable_key','Public publishable key for scheduled email worker invocation');
 end if;
end;
$$;

select cron.schedule(
 'soniqra-email-notification-worker',
 '* * * * *',
 $job$
 select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name='soniqra_email_project_url') || '/functions/v1/send-notification-emails',
  headers := jsonb_build_object(
   'Content-Type','application/json',
   'apikey',(select decrypted_secret from vault.decrypted_secrets where name='soniqra_email_publishable_key')
  ),
  body := '{}'::jsonb
 );
 $job$
);
