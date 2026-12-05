create extension if not exists pg_cron;
alter type public.track_status add value if not exists 'scheduled';
