
-- Fix API key typo in corrective reminder cron job
DO $$
DECLARE
  jid bigint;
BEGIN
  SELECT jobid INTO jid FROM cron.job WHERE jobname = 'corrective-reminders-every-10min';
  IF jid IS NOT NULL THEN PERFORM cron.unschedule(jid); END IF;
END $$;

SELECT cron.schedule(
  'corrective-reminders-every-10min',
  '*/10 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--9ee47ffa-b83b-4a7c-a976-7623b44c102a.lovable.app/api/public/hooks/corrective-reminders',
    headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhdXphZmJiaWFwbHhxc2tycHZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2MTI5MTksImV4cCI6MjA5OTE4ODkxOX0.k-Mzcrg2D4QzR-X1-zlFx0Oijt_Ob2h7gpzm41LFCpc"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
  $$
);

-- Prevent direct execution of trigger helpers (linter hardening)
REVOKE ALL ON FUNCTION public.corrective_assignments_notify_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.corrective_assignments_notify_completed() FROM PUBLIC, anon, authenticated;
