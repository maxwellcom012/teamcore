-- 1. Categories
CREATE TABLE public.match_event_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT match_event_categories_key_format CHECK (key ~ '^[a-z][a-z0-9_]{1,40}$')
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_event_categories TO authenticated;
GRANT ALL ON public.match_event_categories TO service_role;
ALTER TABLE public.match_event_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated can view event categories" ON public.match_event_categories
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff can manage event categories" ON public.match_event_categories
  FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'match_analysis.settings') OR public.has_permission(auth.uid(), 'settings.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'match_analysis.settings') OR public.has_permission(auth.uid(), 'settings.manage'));
CREATE INDEX idx_match_event_categories_sort ON public.match_event_categories (sort_order);

-- 2. Event types
CREATE TABLE public.match_event_types (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  category_key TEXT NOT NULL REFERENCES public.match_event_categories(key) ON UPDATE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  hotkey TEXT,
  needs_start BOOLEAN NOT NULL DEFAULT false,
  needs_end BOOLEAN NOT NULL DEFAULT false,
  needs_receiver BOOLEAN NOT NULL DEFAULT false,
  needs_player BOOLEAN NOT NULL DEFAULT true,
  color_class TEXT NOT NULL DEFAULT 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
  metadata_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT match_event_types_key_format CHECK (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  CONSTRAINT match_event_types_hotkey_len CHECK (hotkey IS NULL OR char_length(hotkey) = 1),
  CONSTRAINT match_event_types_metadata_is_array CHECK (jsonb_typeof(metadata_fields) = 'array')
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_event_types TO authenticated;
GRANT ALL ON public.match_event_types TO service_role;
ALTER TABLE public.match_event_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated can view event types" ON public.match_event_types
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff can manage event types" ON public.match_event_types
  FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'match_analysis.settings') OR public.has_permission(auth.uid(), 'settings.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'match_analysis.settings') OR public.has_permission(auth.uid(), 'settings.manage'));
CREATE INDEX idx_match_event_types_category ON public.match_event_types (category_key);
CREATE INDEX idx_match_event_types_sort ON public.match_event_types (sort_order);
CREATE INDEX idx_match_event_types_active ON public.match_event_types (is_enabled, is_visible);

-- 3. Result / outcome options
CREATE TABLE public.match_event_outcome_options (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  event_type_key TEXT NOT NULL REFERENCES public.match_event_types(key) ON UPDATE CASCADE ON DELETE CASCADE,
  value TEXT NOT NULL,
  label TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (event_type_key, value),
  CONSTRAINT match_event_outcome_value_format CHECK (value ~ '^[a-z][a-z0-9_]{1,40}$')
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_event_outcome_options TO authenticated;
GRANT ALL ON public.match_event_outcome_options TO service_role;
ALTER TABLE public.match_event_outcome_options ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated can view event outcome options" ON public.match_event_outcome_options
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff can manage event outcome options" ON public.match_event_outcome_options
  FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'match_analysis.settings') OR public.has_permission(auth.uid(), 'settings.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'match_analysis.settings') OR public.has_permission(auth.uid(), 'settings.manage'));
CREATE INDEX idx_match_event_outcome_options_type ON public.match_event_outcome_options (event_type_key, sort_order);

-- 4. updated_at + audit triggers
CREATE TRIGGER update_match_event_categories_updated_at BEFORE UPDATE ON public.match_event_categories
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_match_event_types_updated_at BEFORE UPDATE ON public.match_event_types
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_match_event_outcome_options_updated_at BEFORE UPDATE ON public.match_event_outcome_options
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER audit_match_event_categories AFTER INSERT OR UPDATE OR DELETE ON public.match_event_categories
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();
CREATE TRIGGER audit_match_event_types AFTER INSERT OR UPDATE OR DELETE ON public.match_event_types
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();
CREATE TRIGGER audit_match_event_outcome_options AFTER INSERT OR UPDATE OR DELETE ON public.match_event_outcome_options
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

-- 5. Seed with the exact current registry (compatibility, not demo data)
INSERT INTO public.match_event_categories (key, label, sort_order, is_system) VALUES
  ('passing', 'Passing', 10, true),
  ('attacking', 'Attacking', 20, true),
  ('defensive', 'Defensive', 30, true),
  ('duels', 'Duels & Transitions', 40, true),
  ('set_pieces', 'Set Pieces', 50, true),
  ('other', 'Other', 60, true)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.match_event_types (key, label, category_key, is_enabled, is_visible, sort_order, hotkey, needs_start, needs_end, needs_receiver, needs_player, color_class, is_system) VALUES
  ('pass', 'Pass', 'passing', true, true, 10, 'p', true, true, true, true, 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30', true),
  ('pass_key', 'Key Pass', 'passing', true, true, 20, 'k', true, true, true, true, 'bg-blue-600/20 text-blue-800 dark:text-blue-200 border-blue-600/40', true),
  ('cross', 'Cross', 'passing', true, true, 30, 'c', true, true, false, true, 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30', true),
  ('through_ball', 'Through Ball', 'passing', true, true, 40, 't', true, true, true, true, 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30', true),
  ('long_ball', 'Long Ball', 'passing', true, true, 50, 'l', true, true, false, true, 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30', true),
  ('dribble', 'Dribble', 'attacking', true, true, 60, 'd', true, true, false, true, 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30', true),
  ('shot', 'Shot', 'attacking', true, true, 70, 's', true, true, false, true, 'bg-orange-500/20 text-orange-700 dark:text-orange-300 border-orange-500/40', true),
  ('goal', 'Goal', 'attacking', true, true, 80, 'g', true, true, false, true, 'bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border-emerald-500/50', true),
  ('assist', 'Assist', 'attacking', true, true, 90, NULL, false, false, false, true, 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30', true),
  ('chance_created', 'Chance Created', 'attacking', true, true, 100, NULL, true, true, false, true, 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300 border-yellow-500/30', true),
  ('penalty', 'Penalty', 'attacking', true, true, 110, NULL, false, false, false, true, 'bg-orange-600/25 text-orange-800 dark:text-orange-200 border-orange-600/40', true),
  ('own_goal', 'Own Goal', 'attacking', true, true, 120, NULL, false, false, false, true, 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30', true),
  ('conceded_goal', 'Conceded Goal', 'defensive', true, true, 130, 'j', true, true, false, false, 'bg-red-600/20 text-red-800 dark:text-red-200 border-red-600/40', true),
  ('tackle', 'Tackle', 'defensive', true, true, 140, 'x', true, false, false, true, 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30', true),
  ('interception', 'Interception', 'defensive', true, true, 150, 'i', true, false, false, true, 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30', true),
  ('clearance', 'Clearance', 'defensive', true, true, 160, NULL, true, false, false, true, 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30', true),
  ('block', 'Block', 'defensive', true, true, 170, NULL, true, false, false, true, 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30', true),
  ('save', 'Save', 'defensive', true, true, 180, NULL, true, false, false, true, 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30', true),
  ('duel', 'Duel', 'duels', true, true, 190, 'u', true, false, false, true, 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30', true),
  ('aerial_duel', 'Aerial Duel', 'duels', true, true, 200, NULL, true, false, false, true, 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30', true),
  ('turnover_won', 'Turnover Won', 'duels', true, true, 210, NULL, true, false, false, true, 'bg-green-500/15 text-green-700 dark:text-green-300 border-green-500/30', true),
  ('turnover_lost', 'Turnover Lost', 'duels', true, true, 220, NULL, true, false, false, true, 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30', true),
  ('goal_kick', 'Goal Kick', 'set_pieces', true, true, 230, NULL, false, false, false, true, 'bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30', true),
  ('throw_in', 'Throw In', 'set_pieces', true, true, 240, NULL, true, false, false, true, 'bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30', true),
  ('corner_won', 'Corner Won', 'set_pieces', true, true, 250, NULL, false, false, false, true, 'bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30', true),
  ('corner_conceded', 'Corner Conceded', 'set_pieces', true, true, 260, NULL, false, false, false, true, 'bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30', true),
  ('foul_committed', 'Foul Committed', 'other', true, true, 270, NULL, true, false, false, true, 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30', true),
  ('foul_won', 'Foul Won', 'other', true, true, 280, NULL, true, false, false, true, 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30', true),
  ('offside', 'Offside', 'other', true, true, 290, NULL, true, false, false, true, 'bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30', true),
  ('substitution_in', 'Sub In', 'other', true, true, 300, NULL, false, false, false, true, 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30', true),
  ('substitution_out', 'Sub Out', 'other', true, true, 310, NULL, false, false, false, true, 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30', true),
  ('note', 'Note', 'other', true, true, 320, 'n', false, false, false, false, 'bg-slate-400/15 text-slate-700 dark:text-slate-300 border-slate-400/30', true),
  ('yellow_card', 'Yellow Card', 'other', false, false, 330, NULL, false, false, false, false, 'bg-slate-400/15 text-slate-700 dark:text-slate-300 border-slate-400/30', true),
  ('red_card', 'Red Card', 'other', false, false, 340, NULL, false, false, false, false, 'bg-slate-400/15 text-slate-700 dark:text-slate-300 border-slate-400/30', true),
  ('second_yellow', 'Second Yellow', 'other', false, false, 350, NULL, false, false, false, false, 'bg-slate-400/15 text-slate-700 dark:text-slate-300 border-slate-400/30', true),
  ('possession_start', 'Possession Start', 'other', false, false, 360, NULL, false, false, false, false, 'bg-slate-400/15 text-slate-700 dark:text-slate-300 border-slate-400/30', true),
  ('possession_end', 'Possession End', 'other', false, false, 370, NULL, false, false, false, false, 'bg-slate-400/15 text-slate-700 dark:text-slate-300 border-slate-400/30', true)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.match_event_outcome_options (event_type_key, value, label, is_enabled, sort_order) VALUES
  ('pass', 'successful', 'Successful', true, 10),
  ('pass', 'unsuccessful', 'Unsuccessful', true, 20),
  ('pass_key', 'successful', 'Successful', true, 10),
  ('pass_key', 'unsuccessful', 'Unsuccessful', true, 20),
  ('cross', 'successful', 'Successful', true, 10),
  ('cross', 'unsuccessful', 'Unsuccessful', true, 20),
  ('through_ball', 'successful', 'Successful', true, 10),
  ('through_ball', 'unsuccessful', 'Unsuccessful', true, 20),
  ('long_ball', 'successful', 'Successful', true, 10),
  ('long_ball', 'unsuccessful', 'Unsuccessful', true, 20),
  ('dribble', 'successful', 'Successful', true, 10),
  ('dribble', 'unsuccessful', 'Unsuccessful', true, 20),
  ('shot', 'successful', 'Successful', true, 10),
  ('shot', 'unsuccessful', 'Unsuccessful', true, 20),
  ('shot', 'neutral', 'Recorded', true, 30),
  ('goal', 'neutral', 'Recorded', true, 10),
  ('assist', 'neutral', 'Recorded', true, 10),
  ('chance_created', 'neutral', 'Recorded', true, 10),
  ('penalty', 'successful', 'Successful', true, 10),
  ('penalty', 'unsuccessful', 'Unsuccessful', true, 20),
  ('penalty', 'neutral', 'Recorded', true, 30),
  ('own_goal', 'neutral', 'Recorded', true, 10),
  ('conceded_goal', 'neutral', 'Recorded', true, 10),
  ('tackle', 'successful', 'Successful', true, 10),
  ('tackle', 'unsuccessful', 'Unsuccessful', true, 20),
  ('interception', 'neutral', 'Recorded', true, 10),
  ('clearance', 'neutral', 'Recorded', true, 10),
  ('block', 'neutral', 'Recorded', true, 10),
  ('save', 'successful', 'Successful', true, 10),
  ('save', 'unsuccessful', 'Unsuccessful', true, 20),
  ('duel', 'successful', 'Successful', true, 10),
  ('duel', 'unsuccessful', 'Unsuccessful', true, 20),
  ('aerial_duel', 'successful', 'Successful', true, 10),
  ('aerial_duel', 'unsuccessful', 'Unsuccessful', true, 20),
  ('turnover_won', 'neutral', 'Recorded', true, 10),
  ('turnover_lost', 'neutral', 'Recorded', true, 10),
  ('goal_kick', 'neutral', 'Recorded', true, 10),
  ('throw_in', 'neutral', 'Recorded', true, 10),
  ('corner_won', 'neutral', 'Recorded', true, 10),
  ('corner_conceded', 'neutral', 'Recorded', true, 10),
  ('foul_committed', 'neutral', 'Recorded', true, 10),
  ('foul_won', 'neutral', 'Recorded', true, 10),
  ('offside', 'neutral', 'Recorded', true, 10),
  ('substitution_in', 'neutral', 'Recorded', true, 10),
  ('substitution_out', 'neutral', 'Recorded', true, 10),
  ('note', 'neutral', 'Recorded', true, 10),
  ('yellow_card', 'neutral', 'Recorded', true, 10),
  ('red_card', 'neutral', 'Recorded', true, 10),
  ('second_yellow', 'neutral', 'Recorded', true, 10),
  ('possession_start', 'neutral', 'Recorded', true, 10),
  ('possession_end', 'neutral', 'Recorded', true, 10)
ON CONFLICT (event_type_key, value) DO NOTHING;

-- 6. Make match data reference the configurable registry instead of a fixed enum
ALTER TABLE public.match_events
  ALTER COLUMN event_type TYPE TEXT USING event_type::text,
  ALTER COLUMN outcome DROP DEFAULT,
  ALTER COLUMN outcome TYPE TEXT USING outcome::text;
ALTER TABLE public.match_events ALTER COLUMN outcome SET DEFAULT 'neutral';
ALTER TABLE public.match_possessions
  ALTER COLUMN ended_with TYPE TEXT USING ended_with::text;

ALTER TABLE public.match_events
  ADD CONSTRAINT match_events_event_type_fkey
  FOREIGN KEY (event_type) REFERENCES public.match_event_types(key) ON UPDATE CASCADE;
ALTER TABLE public.match_possessions
  ADD CONSTRAINT match_possessions_ended_with_fkey
  FOREIGN KEY (ended_with) REFERENCES public.match_event_types(key) ON UPDATE CASCADE;