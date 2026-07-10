-- ============================================================
-- 0003_site_and_module_settings
-- ============================================================

-- ------------------------------------------------------------
-- Permissions (self-contained)
-- ------------------------------------------------------------
INSERT INTO public.permissions (key, name, module, description) VALUES
  ('settings.manage', 'Manage Site & Module Settings', 'settings', 'Edit club, system, notification, and module configuration'),
  ('settings.view',   'View Site & Module Settings',   'settings', 'View site and module configuration')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key IN ('settings.manage', 'settings.view')
WHERE r.key = 'admin'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key = 'settings.view'
WHERE r.key IN ('coach', 'medical', 'physio', 'analyst', 'manager')
ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------
-- Enums
-- ------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.settings_category AS ENUM ('club', 'system', 'notifications_behavior', 'security', 'branding');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.module_key AS ENUM ('attendance', 'wellness', 'corrective', 'srpe', 'training_load', 'gps');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.theme_preference AS ENUM ('system', 'light', 'dark');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ============================================================
-- Table: site_settings
-- ============================================================
CREATE TABLE public.site_settings (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category     public.settings_category NOT NULL,
  key          TEXT NOT NULL,
  value        JSONB NOT NULL DEFAULT '{}'::jsonb,
  description  TEXT,
  is_secret    BOOLEAN NOT NULL DEFAULT false,
  created_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (category, key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_settings TO authenticated;
GRANT ALL ON public.site_settings TO service_role;

CREATE INDEX site_settings_category_idx ON public.site_settings (category);

CREATE TRIGGER update_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Signed-in users can view non-secret settings"
  ON public.site_settings FOR SELECT
  TO authenticated
  USING (is_secret = false OR public.has_permission(auth.uid(), 'settings.manage'));

CREATE POLICY "Managers can insert settings"
  ON public.site_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'settings.manage'));

CREATE POLICY "Managers can update settings"
  ON public.site_settings FOR UPDATE
  TO authenticated
  USING (public.has_permission(auth.uid(), 'settings.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'settings.manage'));

CREATE POLICY "Managers can delete settings"
  ON public.site_settings FOR DELETE
  TO authenticated
  USING (public.has_permission(auth.uid(), 'settings.manage'));

-- ============================================================
-- Table: module_settings
-- ============================================================
CREATE TABLE public.module_settings (
  module_key    public.module_key PRIMARY KEY,
  display_name  TEXT NOT NULL,
  description   TEXT,
  icon          TEXT,
  is_active     BOOLEAN NOT NULL DEFAULT true,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  config        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.module_settings TO authenticated;
GRANT ALL ON public.module_settings TO service_role;

CREATE INDEX module_settings_active_idx ON public.module_settings (is_active);

CREATE TRIGGER update_module_settings_updated_at
  BEFORE UPDATE ON public.module_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.module_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Signed-in users can view modules"
  ON public.module_settings FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Managers can insert modules"
  ON public.module_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'settings.manage'));

CREATE POLICY "Managers can update modules"
  ON public.module_settings FOR UPDATE
  TO authenticated
  USING (public.has_permission(auth.uid(), 'settings.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'settings.manage'));

CREATE POLICY "No delete of modules"
  ON public.module_settings FOR DELETE
  TO authenticated
  USING (false);

-- ============================================================
-- Table: user_preferences
-- ============================================================
CREATE TABLE public.user_preferences (
  user_id                 UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  theme                   public.theme_preference NOT NULL DEFAULT 'system',
  language                TEXT,
  timezone                TEXT,
  date_format             TEXT,
  push_enabled            BOOLEAN NOT NULL DEFAULT true,
  email_enabled           BOOLEAN NOT NULL DEFAULT true,
  inapp_enabled           BOOLEAN NOT NULL DEFAULT true,
  sound_enabled           BOOLEAN,
  vibration_enabled       BOOLEAN,
  quiet_hours_start       TIME,
  quiet_hours_end         TIME,
  preferences             JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_preferences TO authenticated;
GRANT ALL ON public.user_preferences TO service_role;

CREATE TRIGGER update_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own preferences"
  ON public.user_preferences FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own preferences"
  ON public.user_preferences FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own preferences"
  ON public.user_preferences FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own preferences"
  ON public.user_preferences FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================
-- Helper: is_module_active(module_key)
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_module_active(_module public.module_key)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT is_active FROM public.module_settings WHERE module_key = _module), false);
$$;

REVOKE ALL ON FUNCTION public.is_module_active(public.module_key) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_module_active(public.module_key) TO authenticated, service_role;

-- ============================================================
-- Seed: baseline modules
-- ============================================================
INSERT INTO public.module_settings (module_key, display_name, description, icon, is_active, sort_order, config) VALUES
  ('attendance',    'Attendance',           'Track player attendance at training sessions and matches',                'CalendarCheck', true,  10, '{}'::jsonb),
  ('wellness',      'Wellness Monitoring',  'Daily wellness surveys with configurable reminders and escalation',       'HeartPulse',    true,  20, jsonb_build_object(
      'reminder_times', jsonb_build_array('08:00','12:00'),
      'escalation', jsonb_build_object('after_minutes', 120, 'escalate_to_roles', jsonb_build_array('coach','medical')),
      'score_thresholds', jsonb_build_object('low', 4, 'high', 7)
  )),
  ('corrective',    'Corrective Programs',  'Individualized corrective exercise programs and progress tracking',       'Dumbbell',      true,  30, jsonb_build_object(
      'completion', jsonb_build_object('auto_close_on_100', true, 'require_all_items', true)
  )),
  ('srpe',          'sRPE',                 'Session RPE collection for internal training-load monitoring',            'Activity',      true,  40, jsonb_build_object(
      'reminder_times', jsonb_build_array('19:00'),
      'allowed_session_types', jsonb_build_array('training','match','gym','individual')
  )),
  ('training_load', 'Training Load',        'ACWR and load-management dashboards (enable once sRPE/GPS data flows)',   'LineChart',     false, 50, '{}'::jsonb),
  ('gps',           'GPS Integration',      'External GPS/wearables ingestion (enable when a provider is connected)',  'Satellite',     false, 60, '{}'::jsonb)
ON CONFLICT (module_key) DO NOTHING;

-- ============================================================
-- Seed: baseline site_settings
-- ============================================================
INSERT INTO public.site_settings (category, key, value, description) VALUES
  ('club',                   'name',              to_jsonb('TeamCore FC'::text),   'Club display name'),
  ('club',                   'short_name',        to_jsonb('TCF'::text),            'Club short/abbreviated name'),
  ('club',                   'logo_url',          'null'::jsonb,                    'Club logo URL'),
  ('club',                   'email',             'null'::jsonb,                    'Club contact email'),
  ('club',                   'phone',             'null'::jsonb,                    'Club contact phone'),
  ('system',                 'language',          to_jsonb('en'::text),             'Default UI language'),
  ('system',                 'timezone',          to_jsonb('Europe/London'::text),  'Default timezone'),
  ('system',                 'date_format',       to_jsonb('YYYY-MM-DD'::text),     'Default date format'),
  ('system',                 'week_start',        to_jsonb(1),                       'Week start day (0=Sun, 1=Mon)'),
  ('notifications_behavior', 'push_enabled',      to_jsonb(true),                    'Global push notification switch'),
  ('notifications_behavior', 'sound_enabled',     to_jsonb(true),                    'Play sound on notifications'),
  ('notifications_behavior', 'vibration_enabled', to_jsonb(true),                    'Vibrate on notifications'),
  ('notifications_behavior', 'persistent_enabled',to_jsonb(false),                   'Persistent (sticky) notifications'),
  ('notifications_behavior', 'quiet_hours',       jsonb_build_object('start','22:00','end','07:00'), 'Global quiet hours')
ON CONFLICT (category, key) DO NOTHING;
