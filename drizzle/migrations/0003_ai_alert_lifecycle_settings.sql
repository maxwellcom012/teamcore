ALTER TABLE public.ai_assistant_settings
  ADD COLUMN IF NOT EXISTS stale_alert_days integer NOT NULL DEFAULT 14,
  ADD COLUMN IF NOT EXISTS dedupe_window_days integer NOT NULL DEFAULT 7;

CREATE INDEX IF NOT EXISTS ai_alerts_status_created_idx
  ON public.ai_alerts (status, created_at DESC);

CREATE INDEX IF NOT EXISTS ai_alerts_player_category_idx
  ON public.ai_alerts (player_id, category, created_at DESC);