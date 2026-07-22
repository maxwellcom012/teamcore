-- =========================================================
-- module_settings row
-- =========================================================
INSERT INTO public.module_settings (module_key, display_name, description, is_active, sort_order)
VALUES ('ai_assistant', 'AI Assistant', 'AI-powered risk alerts for sRPE spikes, attendance patterns, wellness drops and corrective lag.', true, 100)
ON CONFLICT (module_key) DO NOTHING;

-- =========================================================
-- Enums
-- =========================================================
DO $$ BEGIN
  CREATE TYPE public.ai_alert_severity AS ENUM ('info','warning','critical');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.ai_alert_category AS ENUM ('load_spike','monotony','absence_pattern','wellness_drop','corrective_lag');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.ai_alert_status AS ENUM ('open','acknowledged','snoozed','resolved');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- =========================================================
-- ai_alerts
-- =========================================================
CREATE TABLE IF NOT EXISTS public.ai_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  severity public.ai_alert_severity NOT NULL,
  category public.ai_alert_category NOT NULL,
  player_id UUID REFERENCES public.players(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  recommendation TEXT,
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  status public.ai_alert_status NOT NULL DEFAULT 'open',
  acknowledged_by UUID REFERENCES auth.users(id),
  acknowledged_at TIMESTAMPTZ,
  snoozed_until TIMESTAMPTZ,
  resolved_by UUID REFERENCES auth.users(id),
  resolved_at TIMESTAMPTZ,
  push_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_alerts_status_created_idx ON public.ai_alerts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_alerts_player_category_idx ON public.ai_alerts (player_id, category, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.ai_alerts TO authenticated;
GRANT ALL ON public.ai_alerts TO service_role;

ALTER TABLE public.ai_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "AI alerts viewable with ai.view" ON public.ai_alerts;
CREATE POLICY "AI alerts viewable with ai.view" ON public.ai_alerts
  FOR SELECT TO authenticated
  USING (public.has_permission(auth.uid(), 'ai.view'));

DROP POLICY IF EXISTS "AI alerts manageable with ai.manage" ON public.ai_alerts;
CREATE POLICY "AI alerts manageable with ai.manage" ON public.ai_alerts
  FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'ai.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'ai.manage'));

CREATE TRIGGER update_ai_alerts_updated_at
  BEFORE UPDATE ON public.ai_alerts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =========================================================
-- ai_assistant_settings (singleton)
-- =========================================================
CREATE TABLE IF NOT EXISTS public.ai_assistant_settings (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id = true),
  srpe_spike_ratio NUMERIC(4,2) NOT NULL DEFAULT 1.5,
  srpe_monotony_threshold NUMERIC(4,2) NOT NULL DEFAULT 2.0,
  absence_count_14d INT NOT NULL DEFAULT 3,
  late_count_14d INT NOT NULL DEFAULT 2,
  wellness_drop_points INT NOT NULL DEFAULT 15,
  wellness_absolute_floor INT NOT NULL DEFAULT 50,
  corrective_lag_day INT NOT NULL DEFAULT 5,
  corrective_lag_pct INT NOT NULL DEFAULT 40,
  categories_enabled JSONB NOT NULL DEFAULT '["load_spike","monotony","absence_pattern","wellness_drop","corrective_lag"]'::jsonb,
  push_min_severity public.ai_alert_severity NOT NULL DEFAULT 'critical',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.ai_assistant_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

GRANT SELECT ON public.ai_assistant_settings TO authenticated;
GRANT ALL ON public.ai_assistant_settings TO service_role;

ALTER TABLE public.ai_assistant_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "AI settings readable with ai.view" ON public.ai_assistant_settings;
CREATE POLICY "AI settings readable with ai.view" ON public.ai_assistant_settings
  FOR SELECT TO authenticated
  USING (public.has_permission(auth.uid(), 'ai.view'));

DROP POLICY IF EXISTS "AI settings writable with ai.manage" ON public.ai_assistant_settings;
CREATE POLICY "AI settings writable with ai.manage" ON public.ai_assistant_settings
  FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'ai.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'ai.manage'));

CREATE TRIGGER update_ai_assistant_settings_updated_at
  BEFORE UPDATE ON public.ai_assistant_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =========================================================
-- Permissions
-- =========================================================
INSERT INTO public.permissions (key, name, description, module) VALUES
  ('ai.view',    'View AI alerts',         'See alerts generated by the AI assistant.', 'ai_assistant'),
  ('ai.manage',  'Manage AI assistant',    'Acknowledge, snooze or resolve alerts; tune detection thresholds; trigger manual scans.', 'ai_assistant'),
  ('ai.export',  'Export AI alerts',       'Export the alert history to a spreadsheet.', 'ai_assistant')
ON CONFLICT (key) DO NOTHING;

-- =========================================================
-- Default role grants
-- =========================================================
-- Admin: all three
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r, public.permissions p
WHERE r.key = 'admin' AND p.key IN ('ai.view','ai.manage','ai.export')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Coach: view only
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r, public.permissions p
WHERE r.key = 'coach' AND p.key = 'ai.view'
ON CONFLICT (role_id, permission_id) DO NOTHING;