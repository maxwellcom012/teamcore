CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Unschedule previous instance if it exists (idempotent re-runs)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ai-assistant-hourly-scan') THEN
    PERFORM cron.unschedule('ai-assistant-hourly-scan');
  END IF;
END $$;

SELECT cron.schedule(
  'ai-assistant-hourly-scan',
  '0 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--9ee47ffa-b83b-4a7c-a976-7623b44c102a.lovable.app/api/public/hooks/ai-scan',
    headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhdXphZmJiaWFwbHhxc2tycHZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2MTI5MTksImV4cCI6MjA5OTE4ODkxOX0.k-Mzcrg2D4QzR-X1-zlFx0Oijt_Ob2h7gpzm41LFCpc"}'::jsonb,
    body := '{"source":"cron"}'::jsonb
  );
  $$
);