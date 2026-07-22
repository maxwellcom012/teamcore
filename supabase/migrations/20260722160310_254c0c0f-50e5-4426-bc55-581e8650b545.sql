
-- Domain enums
CREATE TYPE public.match_status AS ENUM (
  'scheduled', 'live', 'completed', 'postponed', 'cancelled', 'abandoned'
);
CREATE TYPE public.match_competition_type AS ENUM (
  'league', 'cup', 'friendly', 'tournament', 'training_match'
);
CREATE TYPE public.match_venue_type AS ENUM ('home', 'away', 'neutral');
CREATE TYPE public.match_period AS ENUM (
  'pre_match', 'first_half', 'half_time', 'second_half',
  'extra_time_first', 'extra_time_second', 'penalties', 'full_time'
);
CREATE TYPE public.match_side AS ENUM ('own', 'opponent');
CREATE TYPE public.match_event_type AS ENUM (
  'pass', 'pass_key', 'shot', 'shot_on_target', 'shot_off_target', 'shot_blocked',
  'goal', 'assist', 'own_goal', 'penalty_scored', 'penalty_missed',
  'dribble', 'cross', 'tackle', 'interception', 'clearance', 'block',
  'foul_committed', 'foul_won', 'offside',
  'yellow_card', 'red_card', 'second_yellow',
  'save', 'goal_kick', 'throw_in', 'corner_won', 'corner_conceded',
  'substitution_in', 'substitution_out',
  'turnover_won', 'turnover_lost',
  'duel_won', 'duel_lost', 'aerial_won', 'aerial_lost',
  'chance_created', 'through_ball', 'long_ball',
  'possession_start', 'possession_end',
  'note'
);
CREATE TYPE public.match_event_outcome AS ENUM ('successful', 'unsuccessful', 'neutral');
CREATE TYPE public.match_lineup_role AS ENUM ('starter', 'substitute', 'unused_sub', 'not_in_squad');
CREATE TYPE public.match_possession_team AS ENUM ('own', 'opponent', 'contested');

-- MATCHES
CREATE TABLE public.matches (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES public.seasons(id) ON DELETE RESTRICT,
  competition_type public.match_competition_type NOT NULL DEFAULT 'league',
  competition_name TEXT,
  matchday TEXT,
  opponent_name TEXT NOT NULL,
  opponent_logo_url TEXT,
  venue_type public.match_venue_type NOT NULL DEFAULT 'home',
  venue_name TEXT,
  kickoff_at TIMESTAMPTZ NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 90,
  formation_own TEXT,
  formation_opponent TEXT,
  status public.match_status NOT NULL DEFAULT 'scheduled',
  score_own INT,
  score_opponent INT,
  weather TEXT,
  pitch_condition TEXT,
  referee_name TEXT,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_matches_season ON public.matches(season_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_matches_kickoff ON public.matches(kickoff_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_matches_status ON public.matches(status) WHERE deleted_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.matches TO authenticated;
GRANT ALL ON public.matches TO service_role;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "matches_view" ON public.matches FOR SELECT TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.view'));
CREATE POLICY "matches_create" ON public.matches FOR INSERT TO authenticated
  WITH CHECK (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY "matches_update" ON public.matches FOR UPDATE TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.manage'))
  WITH CHECK (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY "matches_delete" ON public.matches FOR DELETE TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.manage'));

CREATE TRIGGER trg_matches_updated BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_matches_audit AFTER INSERT OR UPDATE OR DELETE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

-- MATCH SQUADS
CREATE TABLE public.match_squads (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  role public.match_lineup_role NOT NULL DEFAULT 'starter',
  shirt_number INT,
  position_code TEXT,
  is_captain BOOLEAN NOT NULL DEFAULT false,
  minutes_played INT NOT NULL DEFAULT 0,
  minute_on INT,
  minute_off INT,
  notes TEXT,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id, player_id)
);
CREATE INDEX idx_match_squads_match ON public.match_squads(match_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_match_squads_player ON public.match_squads(player_id) WHERE deleted_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_squads TO authenticated;
GRANT ALL ON public.match_squads TO service_role;
ALTER TABLE public.match_squads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "match_squads_view" ON public.match_squads FOR SELECT TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.view'));
CREATE POLICY "match_squads_manage" ON public.match_squads FOR ALL TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.lineup'))
  WITH CHECK (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.lineup'));

CREATE TRIGGER trg_match_squads_updated BEFORE UPDATE ON public.match_squads
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_match_squads_audit AFTER INSERT OR UPDATE OR DELETE ON public.match_squads
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

-- MATCH POSSESSIONS (created before events so FK can reference it)
CREATE TABLE public.match_possessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  team public.match_possession_team NOT NULL,
  period public.match_period NOT NULL DEFAULT 'first_half',
  start_minute INT NOT NULL,
  start_second INT NOT NULL DEFAULT 0,
  end_minute INT,
  end_second INT,
  duration_seconds INT,
  start_zone TEXT,
  end_zone TEXT,
  pass_count INT NOT NULL DEFAULT 0,
  ended_with public.match_event_type,
  outcome public.match_event_outcome NOT NULL DEFAULT 'neutral',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_match_possessions_match ON public.match_possessions(match_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_match_possessions_team ON public.match_possessions(match_id, team) WHERE deleted_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_possessions TO authenticated;
GRANT ALL ON public.match_possessions TO service_role;
ALTER TABLE public.match_possessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "match_possessions_view" ON public.match_possessions FOR SELECT TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.view'));
CREATE POLICY "match_possessions_manage" ON public.match_possessions FOR ALL TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.tag'))
  WITH CHECK (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.tag'));

CREATE TRIGGER trg_match_possessions_updated BEFORE UPDATE ON public.match_possessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- MATCH EVENTS
CREATE TABLE public.match_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  period public.match_period NOT NULL DEFAULT 'first_half',
  minute INT NOT NULL,
  second INT NOT NULL DEFAULT 0,
  clock_ms BIGINT,
  event_type public.match_event_type NOT NULL,
  outcome public.match_event_outcome NOT NULL DEFAULT 'neutral',
  side public.match_side NOT NULL DEFAULT 'own',
  player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  related_player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  opponent_player_name TEXT,
  x_start NUMERIC(5,2),
  y_start NUMERIC(5,2),
  x_end NUMERIC(5,2),
  y_end NUMERIC(5,2),
  body_part TEXT,
  pressure BOOLEAN NOT NULL DEFAULT false,
  set_piece TEXT,
  xg NUMERIC(5,4),
  xa NUMERIC(5,4),
  possession_id UUID REFERENCES public.match_possessions(id) ON DELETE SET NULL,
  sequence_index INT,
  video_offset_ms BIGINT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  client_event_id TEXT,
  tagged_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  tagged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_match_events_match_time ON public.match_events(match_id, minute, second) WHERE deleted_at IS NULL;
CREATE INDEX idx_match_events_player ON public.match_events(player_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_match_events_type ON public.match_events(match_id, event_type) WHERE deleted_at IS NULL;
CREATE INDEX idx_match_events_possession ON public.match_events(possession_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_match_events_client_dedup
  ON public.match_events(match_id, client_event_id)
  WHERE client_event_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_events TO authenticated;
GRANT ALL ON public.match_events TO service_role;
ALTER TABLE public.match_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "match_events_view" ON public.match_events FOR SELECT TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.view'));
CREATE POLICY "match_events_tag" ON public.match_events FOR INSERT TO authenticated
  WITH CHECK (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY "match_events_edit" ON public.match_events FOR UPDATE TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.tag'))
  WITH CHECK (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY "match_events_delete" ON public.match_events FOR DELETE TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.tag'));

CREATE TRIGGER trg_match_events_updated BEFORE UPDATE ON public.match_events
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
-- audit trigger intentionally OMITTED on match_events (high-frequency stream)

-- MATCH PLAYER STATS
CREATE TABLE public.match_player_stats (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  minutes_played INT NOT NULL DEFAULT 0,
  goals INT NOT NULL DEFAULT 0,
  assists INT NOT NULL DEFAULT 0,
  shots INT NOT NULL DEFAULT 0,
  shots_on_target INT NOT NULL DEFAULT 0,
  passes INT NOT NULL DEFAULT 0,
  passes_successful INT NOT NULL DEFAULT 0,
  key_passes INT NOT NULL DEFAULT 0,
  crosses INT NOT NULL DEFAULT 0,
  dribbles INT NOT NULL DEFAULT 0,
  tackles INT NOT NULL DEFAULT 0,
  interceptions INT NOT NULL DEFAULT 0,
  clearances INT NOT NULL DEFAULT 0,
  blocks INT NOT NULL DEFAULT 0,
  fouls_committed INT NOT NULL DEFAULT 0,
  fouls_won INT NOT NULL DEFAULT 0,
  yellow_cards INT NOT NULL DEFAULT 0,
  red_cards INT NOT NULL DEFAULT 0,
  duels_won INT NOT NULL DEFAULT 0,
  duels_lost INT NOT NULL DEFAULT 0,
  aerials_won INT NOT NULL DEFAULT 0,
  aerials_lost INT NOT NULL DEFAULT 0,
  turnovers_lost INT NOT NULL DEFAULT 0,
  turnovers_won INT NOT NULL DEFAULT 0,
  xg NUMERIC(6,3) NOT NULL DEFAULT 0,
  xa NUMERIC(6,3) NOT NULL DEFAULT 0,
  rating NUMERIC(4,2),
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id, player_id)
);
CREATE INDEX idx_match_player_stats_player ON public.match_player_stats(player_id);
CREATE INDEX idx_match_player_stats_match ON public.match_player_stats(match_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_player_stats TO authenticated;
GRANT ALL ON public.match_player_stats TO service_role;
ALTER TABLE public.match_player_stats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "match_player_stats_view" ON public.match_player_stats FOR SELECT TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.view'));
CREATE POLICY "match_player_stats_manage" ON public.match_player_stats FOR ALL TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.manage'))
  WITH CHECK (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.manage'));

CREATE TRIGGER trg_match_player_stats_updated BEFORE UPDATE ON public.match_player_stats
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- MODULE REGISTRATION
INSERT INTO public.module_settings (module_key, display_name, description, icon, is_active, sort_order)
VALUES ('match_analysis', 'Match Analysis',
        'Match tagging, events, possessions and per-player match stats.',
        'ClipboardList', false, 100)
ON CONFLICT (module_key) DO NOTHING;

-- PERMISSION SEEDS
INSERT INTO public.permissions (key, name, description, module) VALUES
  ('match_analysis.view',     'View matches',          'View matches, lineups, events, possessions and stats.',   'match_analysis'),
  ('match_analysis.manage',   'Manage matches',        'Create, edit and delete match fixtures and results.',      'match_analysis'),
  ('match_analysis.lineup',   'Manage lineups',        'Set match squads, starters, substitutions and captains.',  'match_analysis'),
  ('match_analysis.tag',      'Tag events',            'Record and edit match events and possession sequences.',   'match_analysis'),
  ('match_analysis.review',   'Review tagged data',    'Validate and correct tagged events after a match.',        'match_analysis'),
  ('match_analysis.export',   'Export match data',     'Export match events, stats and reports.',                  'match_analysis'),
  ('match_analysis.settings', 'Manage match settings', 'Configure event taxonomy, formations and defaults.',       'match_analysis'),
  ('match_analysis.delete',   'Delete match data',     'Permanently remove matches and their tagged data.',        'match_analysis')
ON CONFLICT (key) DO NOTHING;

-- DEFAULT ROLE GRANTS
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.key = 'admin' AND p.module = 'match_analysis'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.module = 'match_analysis'
WHERE r.key = 'coach'
  AND p.key IN ('match_analysis.view','match_analysis.lineup','match_analysis.review')
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.module = 'match_analysis'
WHERE r.key = 'analyst'
  AND p.key IN ('match_analysis.view','match_analysis.tag','match_analysis.review','match_analysis.export')
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.module = 'match_analysis' AND p.key = 'match_analysis.view'
WHERE r.key = 'staff'
ON CONFLICT DO NOTHING;
