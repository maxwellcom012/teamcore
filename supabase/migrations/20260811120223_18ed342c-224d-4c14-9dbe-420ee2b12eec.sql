-- Drop the previous match-linked live analysis domain (replaced by an independent module)
DROP TABLE IF EXISTS public.match_live_sequence_steps CASCADE;
DROP TABLE IF EXISTS public.match_live_sequences CASCADE;
DROP TABLE IF EXISTS public.match_live_events CASCADE;
DROP TABLE IF EXISTS public.match_live_half_timings CASCADE;
DROP TABLE IF EXISTS public.match_live_setup CASCADE;
DROP TABLE IF EXISTS public.match_live_analysis CASCADE;
DROP TYPE IF EXISTS public.match_live_status CASCADE;
DROP TYPE IF EXISTS public.match_live_phase CASCADE;
DROP TYPE IF EXISTS public.match_live_event_type CASCADE;
DROP TYPE IF EXISTS public.match_live_outcome CASCADE;
DROP TYPE IF EXISTS public.match_live_channel CASCADE;
DROP TYPE IF EXISTS public.match_live_timing_action CASCADE;

-- ============ ENUMS (independent live analysis domain) ============
CREATE TYPE public.live_session_status AS ENUM ('setup', 'live', 'half_time', 'completed');
CREATE TYPE public.live_period AS ENUM ('pre_match', 'first_half', 'half_time', 'second_half', 'full_time');
CREATE TYPE public.live_phase AS ENUM ('offensive', 'defensive');
CREATE TYPE public.live_timing_action AS ENUM ('start', 'end', 'pause', 'resume');
CREATE TYPE public.live_channel AS ENUM ('left_wide', 'left_half_space', 'central', 'right_half_space', 'right_wide');
CREATE TYPE public.live_event_type AS ENUM (
  'build_up', 'high_build_up', 'attacking_transition', 'box_entry',
  'high_press', 'mid_block', 'low_block', 'direct_ball', 'second_ball'
);
CREATE TYPE public.live_outcome AS ENUM (
  'progressed_zone_2', 'progression', 'final_third_entry', 'box_entry', 'chance', 'shot', 'goal',
  'lost_possession', 'opponent_interception', 'press_broke_build_up',
  'regain', 'forced_turnover', 'forced_long_ball', 'forced_backward_pass',
  'blocked_progression', 'prevented_progression', 'opponent_escaped', 'opponent_progression',
  'opponent_broke_line', 'opponent_entry', 'opponent_final_third_entry', 'opponent_box_entry',
  'second_ball_won', 'second_ball_lost', 'neutral'
);

-- ============ SESSIONS ============
CREATE TABLE public.live_analysis_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT,
  session_date DATE NOT NULL DEFAULT CURRENT_DATE,
  opponent TEXT NOT NULL,
  competition TEXT,
  context TEXT,
  duration_minutes INTEGER,
  playing_style TEXT,
  status public.live_session_status NOT NULL DEFAULT 'setup',
  current_period public.live_period NOT NULL DEFAULT 'pre_match',
  notes TEXT,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_analysis_sessions TO authenticated;
GRANT ALL ON public.live_analysis_sessions TO service_role;
ALTER TABLE public.live_analysis_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY live_sessions_view ON public.live_analysis_sessions FOR SELECT TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.view') OR has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_sessions_insert ON public.live_analysis_sessions FOR INSERT TO authenticated
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_sessions_update ON public.live_analysis_sessions FOR UPDATE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'))
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_sessions_delete ON public.live_analysis_sessions FOR DELETE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.manage'));
CREATE TRIGGER update_live_analysis_sessions_updated_at BEFORE UPDATE ON public.live_analysis_sessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ SETUP ============
CREATE TABLE public.live_analysis_setup (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES public.live_analysis_sessions(id) ON DELETE CASCADE,
  formation TEXT,
  tactical_approach TEXT,
  positions JSONB NOT NULL DEFAULT '[]'::jsonb,
  changes JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_analysis_setup TO authenticated;
GRANT ALL ON public.live_analysis_setup TO service_role;
ALTER TABLE public.live_analysis_setup ENABLE ROW LEVEL SECURITY;
CREATE POLICY live_setup_view ON public.live_analysis_setup FOR SELECT TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.view') OR has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_setup_insert ON public.live_analysis_setup FOR INSERT TO authenticated
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_setup_update ON public.live_analysis_setup FOR UPDATE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'))
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_setup_delete ON public.live_analysis_setup FOR DELETE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.manage'));
CREATE TRIGGER update_live_analysis_setup_updated_at BEFORE UPDATE ON public.live_analysis_setup
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ HALF TIMINGS ============
CREATE TABLE public.live_analysis_half_timings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES public.live_analysis_sessions(id) ON DELETE CASCADE,
  period public.live_period NOT NULL,
  action public.live_timing_action NOT NULL,
  clock_ms INTEGER NOT NULL DEFAULT 0,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX live_half_timings_session_idx ON public.live_analysis_half_timings (session_id, period);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_analysis_half_timings TO authenticated;
GRANT ALL ON public.live_analysis_half_timings TO service_role;
ALTER TABLE public.live_analysis_half_timings ENABLE ROW LEVEL SECURITY;
CREATE POLICY live_timings_view ON public.live_analysis_half_timings FOR SELECT TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.view') OR has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_timings_insert ON public.live_analysis_half_timings FOR INSERT TO authenticated
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_timings_update ON public.live_analysis_half_timings FOR UPDATE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'))
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_timings_delete ON public.live_analysis_half_timings FOR DELETE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.manage'));
CREATE TRIGGER update_live_analysis_half_timings_updated_at BEFORE UPDATE ON public.live_analysis_half_timings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ SEQUENCES ============
CREATE TABLE public.live_analysis_sequences (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES public.live_analysis_sessions(id) ON DELETE CASCADE,
  client_event_id TEXT NOT NULL,
  phase public.live_phase NOT NULL DEFAULT 'offensive',
  event_type public.live_event_type NOT NULL DEFAULT 'build_up',
  outcome public.live_outcome,
  channel public.live_channel,
  period public.live_period NOT NULL DEFAULT 'first_half',
  clock_ms INTEGER NOT NULL DEFAULT 0,
  minute INTEGER NOT NULL DEFAULT 0,
  second INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (session_id, client_event_id)
);
CREATE INDEX live_sequences_session_idx ON public.live_analysis_sequences (session_id, period);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_analysis_sequences TO authenticated;
GRANT ALL ON public.live_analysis_sequences TO service_role;
ALTER TABLE public.live_analysis_sequences ENABLE ROW LEVEL SECURITY;
CREATE POLICY live_sequences_view ON public.live_analysis_sequences FOR SELECT TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.view') OR has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_sequences_insert ON public.live_analysis_sequences FOR INSERT TO authenticated
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_sequences_update ON public.live_analysis_sequences FOR UPDATE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'))
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_sequences_delete ON public.live_analysis_sequences FOR DELETE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.manage'));
CREATE TRIGGER update_live_analysis_sequences_updated_at BEFORE UPDATE ON public.live_analysis_sequences
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ SEQUENCE STEPS ============
CREATE TABLE public.live_analysis_sequence_steps (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sequence_id UUID NOT NULL REFERENCES public.live_analysis_sequences(id) ON DELETE CASCADE,
  sequence_index INTEGER NOT NULL,
  player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  position_code TEXT,
  clock_ms INTEGER NOT NULL DEFAULT 0,
  x NUMERIC NOT NULL,
  y NUMERIC NOT NULL,
  channel public.live_channel,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sequence_id, sequence_index)
);
CREATE INDEX live_sequence_steps_seq_idx ON public.live_analysis_sequence_steps (sequence_id, sequence_index);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_analysis_sequence_steps TO authenticated;
GRANT ALL ON public.live_analysis_sequence_steps TO service_role;
ALTER TABLE public.live_analysis_sequence_steps ENABLE ROW LEVEL SECURITY;
CREATE POLICY live_steps_view ON public.live_analysis_sequence_steps FOR SELECT TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.view') OR has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_steps_insert ON public.live_analysis_sequence_steps FOR INSERT TO authenticated
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_steps_update ON public.live_analysis_sequence_steps FOR UPDATE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'))
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_steps_delete ON public.live_analysis_sequence_steps FOR DELETE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE TRIGGER update_live_analysis_sequence_steps_updated_at BEFORE UPDATE ON public.live_analysis_sequence_steps
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ EVENTS ============
CREATE TABLE public.live_analysis_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES public.live_analysis_sessions(id) ON DELETE CASCADE,
  client_event_id TEXT NOT NULL,
  phase public.live_phase NOT NULL,
  event_type public.live_event_type NOT NULL,
  outcome public.live_outcome,
  channel public.live_channel,
  period public.live_period NOT NULL,
  clock_ms INTEGER NOT NULL DEFAULT 0,
  minute INTEGER NOT NULL DEFAULT 0,
  second INTEGER NOT NULL DEFAULT 0,
  x NUMERIC NOT NULL,
  y NUMERIC NOT NULL,
  player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  opponent_player_name TEXT,
  linked_event_id UUID REFERENCES public.live_analysis_events(id) ON DELETE SET NULL,
  note TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  tagged_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (session_id, client_event_id)
);
CREATE INDEX live_events_session_idx ON public.live_analysis_events (session_id, period);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_analysis_events TO authenticated;
GRANT ALL ON public.live_analysis_events TO service_role;
ALTER TABLE public.live_analysis_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY live_events_view ON public.live_analysis_events FOR SELECT TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.view') OR has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_events_insert ON public.live_analysis_events FOR INSERT TO authenticated
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_events_update ON public.live_analysis_events FOR UPDATE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'))
  WITH CHECK (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE POLICY live_events_delete ON public.live_analysis_events FOR DELETE TO authenticated
  USING (has_permission(auth.uid(), 'match_analysis.tag') OR has_permission(auth.uid(), 'match_analysis.manage'));
CREATE TRIGGER update_live_analysis_events_updated_at BEFORE UPDATE ON public.live_analysis_events
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();