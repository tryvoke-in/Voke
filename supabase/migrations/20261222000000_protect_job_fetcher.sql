-- fetch-real-jobs deletes old postings, so it now requires a shared secret.
--
-- The secret is not stored in this file. On a new project, set the same value in:
--   1. the function secret CRON_SECRET
--        supabase secrets set CRON_SECRET=<value>
--   2. Vault, for the cron job
--        select vault.create_secret('<value>', 'cron_secret');
-- and deploy the function with --no-verify-jwt.

-- Same job name, so this replaces the schedule from 20260815000001.
SELECT cron.schedule(
  'daily-job-fetch',
  '0 0 * * *', -- Every day at midnight
  $$
    SELECT net.http_post(
      url:='https://qjytxvnszdfzvrlzcbzy.supabase.co/functions/v1/fetch-real-jobs',
      headers:=jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
      ),
      body:=jsonb_build_object('source', 'cron'),
      timeout_milliseconds:=150000
    );
  $$
);
