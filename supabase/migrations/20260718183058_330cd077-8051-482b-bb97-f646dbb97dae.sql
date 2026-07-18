
-- 1) presence_signals
CREATE TABLE public.presence_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  signal_type TEXT NOT NULL CHECK (signal_type IN ('heartbeat','push_received')),
  push_id UUID,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_agent TEXT,
  platform TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_presence_profile_time ON public.presence_signals(profile_id, occurred_at DESC);
CREATE INDEX idx_presence_player_time ON public.presence_signals(player_id, occurred_at DESC);
CREATE INDEX idx_presence_push_id ON public.presence_signals(push_id) WHERE push_id IS NOT NULL;

GRANT SELECT, INSERT ON public.presence_signals TO authenticated;
GRANT ALL ON public.presence_signals TO service_role;

ALTER TABLE public.presence_signals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own insert" ON public.presence_signals
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = profile_id);

CREATE POLICY "self read" ON public.presence_signals
  FOR SELECT TO authenticated
  USING (auth.uid() = profile_id);

CREATE POLICY "staff read" ON public.presence_signals
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'coach')
    OR public.has_role(auth.uid(), 'analyst')
    OR public.has_role(auth.uid(), 'medical')
  );

-- 2) wellness_push_dispatches
CREATE TABLE public.wellness_push_dispatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  window_date DATE NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_wpd_player_date ON public.wellness_push_dispatches(player_id, window_date);
CREATE INDEX idx_wpd_window_date ON public.wellness_push_dispatches(window_date);

GRANT SELECT ON public.wellness_push_dispatches TO authenticated;
GRANT ALL ON public.wellness_push_dispatches TO service_role;

ALTER TABLE public.wellness_push_dispatches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "staff read wpd" ON public.wellness_push_dispatches
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'coach')
    OR public.has_role(auth.uid(), 'analyst')
    OR public.has_role(auth.uid(), 'medical')
    OR EXISTS (
      SELECT 1 FROM public.players p
      WHERE p.id = wellness_push_dispatches.player_id AND p.profile_id = auth.uid()
    )
  );

-- 3) get_wellness_compliance function
CREATE OR REPLACE FUNCTION public.get_wellness_compliance(
  _player_id UUID,
  _from DATE,
  _to DATE
)
RETURNS TABLE (
  day DATE,
  submitted BOOLEAN,
  heartbeat_count INT,
  push_dispatched INT,
  push_delivered INT,
  classification TEXT
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH days AS (
    SELECT generate_series(_from, _to, INTERVAL '1 day')::date AS day
  ),
  player AS (
    SELECT id, profile_id FROM public.players WHERE id = _player_id
  ),
  subs AS (
    SELECT submission_date::date AS day
    FROM public.wellness_submissions
    WHERE player_id = _player_id
      AND submission_date BETWEEN _from AND _to
  ),
  hb AS (
    SELECT occurred_at::date AS day, COUNT(*)::int AS cnt
    FROM public.presence_signals ps
    JOIN player pl ON pl.profile_id = ps.profile_id
    WHERE ps.signal_type = 'heartbeat'
      AND ps.occurred_at::date BETWEEN _from AND _to
    GROUP BY 1
  ),
  disp AS (
    SELECT window_date AS day,
           COUNT(*)::int AS sent,
           COUNT(delivered_at)::int AS delivered
    FROM public.wellness_push_dispatches
    WHERE player_id = _player_id
      AND window_date BETWEEN _from AND _to
    GROUP BY 1
  ),
  has_sub AS (
    SELECT EXISTS (SELECT 1 FROM public.push_subscriptions ps
                   JOIN player pl ON pl.profile_id = ps.user_id
                   WHERE ps.deleted_at IS NULL) AS enabled
  )
  SELECT
    d.day,
    (s.day IS NOT NULL) AS submitted,
    COALESCE(hb.cnt, 0) AS heartbeat_count,
    COALESCE(disp.sent, 0) AS push_dispatched,
    COALESCE(disp.delivered, 0) AS push_delivered,
    CASE
      WHEN s.day IS NOT NULL THEN 'green'
      WHEN NOT (SELECT enabled FROM has_sub) THEN 'unknown'
      WHEN COALESCE(disp.delivered, 0) > 0 THEN 'red'
      WHEN COALESCE(hb.cnt, 0) > 0 THEN 'yellow'
      ELSE 'gray'
    END AS classification
  FROM days d
  LEFT JOIN subs s ON s.day = d.day
  LEFT JOIN hb ON hb.day = d.day
  LEFT JOIN disp ON disp.day = d.day
  ORDER BY d.day;
$$;

GRANT EXECUTE ON FUNCTION public.get_wellness_compliance(UUID, DATE, DATE) TO authenticated;

-- 4) Retention cleanup: delete presence signals older than 60 days
CREATE OR REPLACE FUNCTION public.presence_signals_cleanup()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.presence_signals WHERE occurred_at < now() - INTERVAL '60 days';
$$;

CREATE EXTENSION IF NOT EXISTS pg_cron;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'presence-signals-cleanup') THEN
    PERFORM cron.schedule('presence-signals-cleanup', '17 3 * * *', $cron$ SELECT public.presence_signals_cleanup(); $cron$);
  END IF;
END $$;
