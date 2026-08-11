-- ============ ENUMS ============
CREATE TYPE public.match_live_status AS ENUM ('setup', 'live', 'half_time', 'completed');
CREATE TYPE public.match_live_phase AS ENUM ('offensive', 'defensive');
CREATE TYPE public.match_live_event_type AS ENUM (
  'build_up', 'high_build_up', 'attacking_transition', 'box_entry',
  'high_press', 'mid_block', 'low_block', 'direct_ball', 'second_ball'
);
CREATE TYPE public.match_live_outcome AS ENUM (
  'regain', 'forced_turnover', 'forced_long_ball', 'forced_backward_pass',
  'blocked_progression', 'opponent_escaped', 'opponent_progression',
  'opponent_final_third_entry', 'opponent_box_entry',
  'chance', 'shot', 'goal',
  'progression', 'final_third_entry', 'lost_possession', 'neutral'
);
CREATE TYPE public.match_live_channel AS ENUM ('left_wide', 'left_half_space', 'central', 'right_half_space', 'right_wide');
CREATE TYPE public.match_live_timing_action AS ENUM ('start', 'end', 'pause', 'resume');

-- ============ SESSION ============
CREATE TABLE public.match_live_analysis (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  status public.match_live_status NOT NULL DEFAULT 'setup',
  playing_style TEXT,
  current_period public.match_period NOT NULL DEFAULT 'pre_match',
  notes TEXT,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_live_analysis TO authenticated;
GRANT ALL ON public.match_live_analysis TO service_role;
ALTER TABLE public.match_live_analysis ENABLE ROW LEVEL SECURITY;
CREATE POLICY match_live_analysis_view ON public.match_live_analysis FOR SELECT TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.view'));
CREATE POLICY match_live_analysis_tag ON public.match_live_analysis FOR INSERT TO authenticated
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_analysis_edit ON public.match_live_analysis FOR UPDATE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'))
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_analysis_delete ON public.match_live_analysis FOR DELETE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE TRIGGER update_match_live_analysis_updated_at BEFORE UPDATE ON public.match_live_analysis
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ SETUP ============
CREATE TABLE public.match_live_setup (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  formation TEXT,
  tactical_approach TEXT,
  positions JSONB NOT NULL DEFAULT '[]'::jsonb,
  changes JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_live_setup TO authenticated;
GRANT ALL ON public.match_live_setup TO service_role;
ALTER TABLE public.match_live_setup ENABLE ROW LEVEL SECURITY;
CREATE POLICY match_live_setup_view ON public.match_live_setup FOR SELECT TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.view'));
CREATE POLICY match_live_setup_tag ON public.match_live_setup FOR INSERT TO authenticated
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_setup_edit ON public.match_live_setup FOR UPDATE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'))
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_setup_delete ON public.match_live_setup FOR DELETE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE TRIGGER update_match_live_setup_updated_at BEFORE UPDATE ON public.match_live_setup
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ HALF TIMINGS ============
CREATE TABLE public.match_live_half_timings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  period public.match_period NOT NULL,
  action public.match_live_timing_action NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  clock_ms BIGINT NOT NULL DEFAULT 0,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_match_live_half_timings_match ON public.match_live_half_timings (match_id, period);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_live_half_timings TO authenticated;
GRANT ALL ON public.match_live_half_timings TO service_role;
ALTER TABLE public.match_live_half_timings ENABLE ROW LEVEL SECURITY;
CREATE POLICY match_live_half_timings_view ON public.match_live_half_timings FOR SELECT TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.view'));
CREATE POLICY match_live_half_timings_tag ON public.match_live_half_timings FOR INSERT TO authenticated
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_half_timings_edit ON public.match_live_half_timings FOR UPDATE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'))
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_half_timings_delete ON public.match_live_half_timings FOR DELETE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE TRIGGER update_match_live_half_timings_updated_at BEFORE UPDATE ON public.match_live_half_timings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ LIVE EVENTS ============
CREATE TABLE public.match_live_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  phase public.match_live_phase NOT NULL,
  event_type public.match_live_event_type NOT NULL,
  outcome public.match_live_outcome,
  channel public.match_live_channel,
  period public.match_period NOT NULL DEFAULT 'first_half',
  clock_ms BIGINT NOT NULL DEFAULT 0,
  minute INTEGER NOT NULL DEFAULT 0,
  second INTEGER NOT NULL DEFAULT 0,
  x NUMERIC NOT NULL,
  y NUMERIC NOT NULL,
  player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  opponent_player_name TEXT,
  note TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  client_event_id TEXT,
  tagged_by UUID,
  tagged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_match_live_events_match_period ON public.match_live_events (match_id, period);
CREATE INDEX idx_match_live_events_clock ON public.match_live_events (match_id, clock_ms);
CREATE UNIQUE INDEX uq_match_live_events_client ON public.match_live_events (match_id, client_event_id) WHERE client_event_id IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_live_events TO authenticated;
GRANT ALL ON public.match_live_events TO service_role;
ALTER TABLE public.match_live_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY match_live_events_view ON public.match_live_events FOR SELECT TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.view'));
CREATE POLICY match_live_events_tag ON public.match_live_events FOR INSERT TO authenticated
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_events_edit ON public.match_live_events FOR UPDATE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'))
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_events_delete ON public.match_live_events FOR DELETE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE TRIGGER update_match_live_events_updated_at BEFORE UPDATE ON public.match_live_events
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ SEQUENCES ============
CREATE TABLE public.match_live_sequences (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  phase public.match_live_phase NOT NULL DEFAULT 'offensive',
  event_type public.match_live_event_type NOT NULL DEFAULT 'build_up',
  outcome public.match_live_outcome,
  channel public.match_live_channel,
  period public.match_period NOT NULL DEFAULT 'first_half',
  started_clock_ms BIGINT NOT NULL DEFAULT 0,
  ended_clock_ms BIGINT,
  note TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  client_event_id TEXT,
  tagged_by UUID,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_match_live_sequences_match_period ON public.match_live_sequences (match_id, period);
CREATE UNIQUE INDEX uq_match_live_sequences_client ON public.match_live_sequences (match_id, client_event_id) WHERE client_event_id IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_live_sequences TO authenticated;
GRANT ALL ON public.match_live_sequences TO service_role;
ALTER TABLE public.match_live_sequences ENABLE ROW LEVEL SECURITY;
CREATE POLICY match_live_sequences_view ON public.match_live_sequences FOR SELECT TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.view'));
CREATE POLICY match_live_sequences_tag ON public.match_live_sequences FOR INSERT TO authenticated
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_sequences_edit ON public.match_live_sequences FOR UPDATE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'))
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_sequences_delete ON public.match_live_sequences FOR DELETE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE TRIGGER update_match_live_sequences_updated_at BEFORE UPDATE ON public.match_live_sequences
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.match_live_sequence_steps (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sequence_id UUID NOT NULL REFERENCES public.match_live_sequences(id) ON DELETE CASCADE,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  sequence_index INTEGER NOT NULL DEFAULT 0,
  player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  x NUMERIC NOT NULL,
  y NUMERIC NOT NULL,
  clock_ms BIGINT NOT NULL DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_match_live_sequence_steps_seq ON public.match_live_sequence_steps (sequence_id, sequence_index);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_live_sequence_steps TO authenticated;
GRANT ALL ON public.match_live_sequence_steps TO service_role;
ALTER TABLE public.match_live_sequence_steps ENABLE ROW LEVEL SECURITY;
CREATE POLICY match_live_sequence_steps_view ON public.match_live_sequence_steps FOR SELECT TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.view'));
CREATE POLICY match_live_sequence_steps_tag ON public.match_live_sequence_steps FOR INSERT TO authenticated
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_sequence_steps_edit ON public.match_live_sequence_steps FOR UPDATE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'))
  WITH CHECK (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE POLICY match_live_sequence_steps_delete ON public.match_live_sequence_steps FOR DELETE TO authenticated
  USING (is_module_active('match_analysis') AND has_permission(auth.uid(), 'match_analysis.tag'));
CREATE TRIGGER update_match_live_sequence_steps_updated_at BEFORE UPDATE ON public.match_live_sequence_steps
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();