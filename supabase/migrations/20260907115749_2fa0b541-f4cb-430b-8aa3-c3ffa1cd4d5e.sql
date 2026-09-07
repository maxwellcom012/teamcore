CREATE TABLE public.competitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  type match_competition_type NOT NULL DEFAULT 'league',
  description text,
  default_duration_minutes integer NOT NULL DEFAULT 90,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  deleted_at timestamptz,
  deleted_by uuid
);

CREATE UNIQUE INDEX competitions_season_slug_key ON public.competitions (season_id, slug) WHERE deleted_at IS NULL;
CREATE INDEX competitions_season_idx ON public.competitions (season_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.competitions TO authenticated;
GRANT ALL ON public.competitions TO service_role;

ALTER TABLE public.competitions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view competitions"
  ON public.competitions FOR SELECT TO authenticated
  USING (deleted_at IS NULL);

CREATE POLICY "Season managers can insert competitions"
  ON public.competitions FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'seasons.manage'));

CREATE POLICY "Season managers can update competitions"
  ON public.competitions FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'seasons.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'seasons.manage'));

CREATE POLICY "Season managers can delete competitions"
  ON public.competitions FOR DELETE TO authenticated
  USING (public.has_permission(auth.uid(), 'seasons.manage'));

CREATE TRIGGER update_competitions_updated_at
  BEFORE UPDATE ON public.competitions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.matches
  ADD COLUMN competition_id uuid REFERENCES public.competitions(id) ON DELETE SET NULL,
  ADD COLUMN round_label text;

CREATE INDEX matches_competition_idx ON public.matches (competition_id);