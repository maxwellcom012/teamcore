CREATE TABLE public.activity_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  user_role text,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  end_reason text,
  active_seconds integer NOT NULL DEFAULT 0,
  device_type text,
  browser text,
  operating_system text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.activity_sessions TO authenticated;
GRANT ALL ON public.activity_sessions TO service_role;
ALTER TABLE public.activity_sessions ENABLE ROW LEVEL SECURITY;
CREATE INDEX activity_sessions_user_started_idx ON public.activity_sessions (user_id, started_at DESC);
CREATE INDEX activity_sessions_started_idx ON public.activity_sessions (started_at DESC);

CREATE TABLE public.activity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  session_id uuid REFERENCES public.activity_sessions(id) ON DELETE CASCADE,
  user_role text,
  event_type text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  route text,
  page_name text,
  feature text,
  entity_type text,
  entity_id uuid,
  match_id uuid,
  player_id uuid,
  duration_ms integer,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  device_type text,
  browser text,
  operating_system text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.activity_events TO authenticated;
GRANT ALL ON public.activity_events TO service_role;
ALTER TABLE public.activity_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX activity_events_user_time_idx ON public.activity_events (user_id, occurred_at DESC);
CREATE INDEX activity_events_time_idx ON public.activity_events (occurred_at DESC);
CREATE INDEX activity_events_type_idx ON public.activity_events (event_type, occurred_at DESC);
CREATE INDEX activity_events_session_idx ON public.activity_events (session_id);
CREATE INDEX activity_events_match_idx ON public.activity_events (match_id) WHERE match_id IS NOT NULL;
CREATE INDEX activity_events_player_idx ON public.activity_events (player_id) WHERE player_id IS NOT NULL;

INSERT INTO public.permissions (key, module, name, description) VALUES
  ('activity.view', 'admin', 'View user activity', 'See who used TeamCore, when, and which pages they opened'),
  ('activity.export', 'admin', 'Export user activity', 'Download user activity as CSV'),
  ('activity.manage', 'admin', 'Manage activity retention', 'Delete activity older than the retention period')
ON CONFLICT (key) DO NOTHING;
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r CROSS JOIN public.permissions p
WHERE r.key = 'admin' AND p.key IN ('activity.view','activity.export','activity.manage')
ON CONFLICT DO NOTHING;

-- Users write only their own rows; only authorised staff can read.
CREATE POLICY "Own session insert" ON public.activity_sessions FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "Activity viewers read sessions" ON public.activity_sessions FOR SELECT TO authenticated
  USING (public.has_permission(auth.uid(), 'activity.view'));
CREATE POLICY "Own event insert" ON public.activity_events FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND (session_id IS NULL OR EXISTS (
    SELECT 1 FROM public.activity_sessions s WHERE s.id = session_id AND s.user_id = auth.uid())));
CREATE POLICY "Activity viewers read events" ON public.activity_events FOR SELECT TO authenticated
  USING (public.has_permission(auth.uid(), 'activity.view'));

-- Session upsert/heartbeat: only the owner, active time capped per call.
CREATE OR REPLACE FUNCTION public.activity_touch_session(
  _session_id uuid, _active_delta integer, _end boolean DEFAULT false, _end_reason text DEFAULT NULL,
  _role text DEFAULT NULL, _device text DEFAULT NULL, _browser text DEFAULT NULL, _os text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _d integer := GREATEST(0, LEAST(COALESCE(_active_delta,0), 120));
BEGIN
  IF _uid IS NULL THEN RETURN; END IF;
  INSERT INTO activity_sessions (id, user_id, user_role, device_type, browser, operating_system, active_seconds)
  VALUES (_session_id, _uid, _role, _device, _browser, _os, _d)
  ON CONFLICT (id) DO UPDATE SET
    active_seconds = activity_sessions.active_seconds + _d,
    last_activity_at = CASE WHEN _d > 0 THEN now() ELSE activity_sessions.last_activity_at END,
    ended_at = CASE WHEN _end THEN now() ELSE activity_sessions.ended_at END,
    end_reason = CASE WHEN _end THEN COALESCE(_end_reason, 'ended') ELSE activity_sessions.end_reason END
  WHERE activity_sessions.user_id = _uid AND activity_sessions.ended_at IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.activity_touch_session(uuid,integer,boolean,text,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activity_touch_session(uuid,integer,boolean,text,text,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.activity_purge(_older_than_days integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _n integer;
BEGIN
  IF NOT has_permission(auth.uid(), 'activity.manage') THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF _older_than_days < 30 THEN RAISE EXCEPTION 'Retention must be at least 30 days'; END IF;
  DELETE FROM activity_events WHERE occurred_at < now() - make_interval(days => _older_than_days);
  GET DIAGNOSTICS _n = ROW_COUNT;
  DELETE FROM activity_sessions WHERE started_at < now() - make_interval(days => _older_than_days);
  RETURN _n;
END $$;
REVOKE ALL ON FUNCTION public.activity_purge(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activity_purge(integer) TO authenticated;