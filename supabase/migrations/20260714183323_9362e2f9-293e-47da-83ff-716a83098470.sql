
-- Ensure required extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- ================================================================
-- Corrective assignment triggers → HTTP hooks
-- ================================================================
CREATE OR REPLACE FUNCTION public.corrective_assignments_notify_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.player_id IS NOT NULL AND NEW.deleted_at IS NULL THEN
    PERFORM net.http_post(
      url := 'https://project--9ee47ffa-b83b-4a7c-a976-7623b44c102a.lovable.app/api/public/hooks/corrective-assigned',
      headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhdXphZmJiaWFwbHhxc2tycHZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2MTI5MTksImV4cCI6MjA5OTE4ODkxOX0.k-Mzcrg2D4QzR-X1-zlFx0Oijt_Ob2h7gpzm41LFCpc"}'::jsonb,
      body := jsonb_build_object('assignment_id', NEW.id::text)
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.corrective_assignments_notify_completed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'completed' AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    PERFORM net.http_post(
      url := 'https://project--9ee47ffa-b83b-4a7c-a976-7623b44c102a.lovable.app/api/public/hooks/corrective-completed',
      headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhdXphZmJiaWFwbHhxc2tycHZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2MTI5MTksImV4cCI6MjA5OTE4ODkxOX0.k-Mzcrg2D4QzR-X1-zlFx0Oijt_Ob2h7gpzm41LFCpc"}'::jsonb,
      body := jsonb_build_object('assignment_id', NEW.id::text)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS corrective_assignments_after_insert_notify ON public.corrective_assignments;
CREATE TRIGGER corrective_assignments_after_insert_notify
AFTER INSERT ON public.corrective_assignments
FOR EACH ROW EXECUTE FUNCTION public.corrective_assignments_notify_insert();

DROP TRIGGER IF EXISTS corrective_assignments_after_complete_notify ON public.corrective_assignments;
CREATE TRIGGER corrective_assignments_after_complete_notify
AFTER UPDATE OF status ON public.corrective_assignments
FOR EACH ROW EXECUTE FUNCTION public.corrective_assignments_notify_completed();

-- ================================================================
-- Cron jobs: reschedule sRPE to 10 min, add wellness + corrective crons
-- ================================================================
DO $$
DECLARE
  jid bigint;
BEGIN
  SELECT jobid INTO jid FROM cron.job WHERE jobname = 'srpe-reminders-every-30min';
  IF jid IS NOT NULL THEN PERFORM cron.unschedule(jid); END IF;

  SELECT jobid INTO jid FROM cron.job WHERE jobname = 'srpe-reminders-every-10min';
  IF jid IS NOT NULL THEN PERFORM cron.unschedule(jid); END IF;

  SELECT jobid INTO jid FROM cron.job WHERE jobname = 'wellness-reminders-every-10min';
  IF jid IS NOT NULL THEN PERFORM cron.unschedule(jid); END IF;

  SELECT jobid INTO jid FROM cron.job WHERE jobname = 'corrective-reminders-every-10min';
  IF jid IS NOT NULL THEN PERFORM cron.unschedule(jid); END IF;
END $$;

SELECT cron.schedule(
  'srpe-reminders-every-10min',
  '*/10 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--9ee47ffa-b83b-4a7c-a976-7623b44c102a.lovable.app/api/public/hooks/srpe-reminders',
    headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhdXphZmJiaWFwbHhxc2tycHZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2MTI5MTksImV4cCI6MjA5OTE4ODkxOX0.k-Mzcrg2D4QzR-X1-zlFx0Oijt_Ob2h7gpzm41LFCpc"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
  $$
);

SELECT cron.schedule(
  'wellness-reminders-every-10min',
  '*/10 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--9ee47ffa-b83b-4a7c-a976-7623b44c102a.lovable.app/api/public/hooks/wellness-reminders',
    headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhdXphZmJiaWFwbHhxc2tycHZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2MTI5MTksImV4cCI6MjA5OTE4ODkxOX0.k-Mzcrg2D4QzR-X1-zlFx0Oijt_Ob2h7gpzm41LFCpc"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
  $$
);

SELECT cron.schedule(
  'corrective-reminders-every-10min',
  '*/10 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--9ee47ffa-b83b-4a7c-a976-7623b44c102a.lovable.app/api/public/hooks/corrective-reminders',
    headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhbm9uIiwiaWF0IjoxNzgzNjEyOTE5LCJleHAiOjIwOTkxODg5MTl9.k-Mzcrg2D4QzR-X1-zlFx0Oijt_Ob2h7gpzm41LFCpc"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
  $$
);
