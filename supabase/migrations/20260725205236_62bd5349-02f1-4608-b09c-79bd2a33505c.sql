
-- 1. Extend matches with abandoned flag (duration_minutes already exists)
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS abandoned BOOLEAN NOT NULL DEFAULT false;

-- 2. Participation table
CREATE TABLE IF NOT EXISTS public.match_participations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  squad_player_id UUID REFERENCES public.match_squads(id) ON DELETE SET NULL,
  position TEXT,
  is_starter BOOLEAN NOT NULL DEFAULT false,
  minute_in INTEGER NOT NULL DEFAULT 0,
  minute_out INTEGER,
  minutes_played INTEGER NOT NULL DEFAULT 0,
  is_captain BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT match_participations_minutes_nonneg CHECK (minute_in >= 0 AND minutes_played >= 0),
  CONSTRAINT match_participations_out_after_in CHECK (minute_out IS NULL OR minute_out >= minute_in)
);

CREATE UNIQUE INDEX IF NOT EXISTS match_participations_unique_active
  ON public.match_participations (match_id, player_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS match_participations_match_idx
  ON public.match_participations (match_id) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS match_participations_player_idx
  ON public.match_participations (player_id) WHERE deleted_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_participations TO authenticated;
GRANT ALL ON public.match_participations TO service_role;

ALTER TABLE public.match_participations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can view match participation"
  ON public.match_participations FOR SELECT TO authenticated
  USING (
    public.has_permission(auth.uid(), 'match_analysis.view')
    OR public.has_permission(auth.uid(), 'match_analysis.manage')
    OR public.has_permission(auth.uid(), 'match_analysis.tag')
    OR public.has_permission(auth.uid(), 'match_analysis.review')
    OR public.has_permission(auth.uid(), 'match_analysis.lineup')
  );

CREATE POLICY "Staff can insert match participation"
  ON public.match_participations FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission(auth.uid(), 'match_analysis.manage')
    OR public.has_permission(auth.uid(), 'match_analysis.lineup')
  );

CREATE POLICY "Staff can update match participation"
  ON public.match_participations FOR UPDATE TO authenticated
  USING (
    public.has_permission(auth.uid(), 'match_analysis.manage')
    OR public.has_permission(auth.uid(), 'match_analysis.lineup')
  )
  WITH CHECK (
    public.has_permission(auth.uid(), 'match_analysis.manage')
    OR public.has_permission(auth.uid(), 'match_analysis.lineup')
  );

CREATE POLICY "Staff can delete match participation"
  ON public.match_participations FOR DELETE TO authenticated
  USING (
    public.has_permission(auth.uid(), 'match_analysis.manage')
    OR public.has_permission(auth.uid(), 'match_analysis.lineup')
  );

CREATE TRIGGER update_match_participations_updated_at
  BEFORE UPDATE ON public.match_participations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
