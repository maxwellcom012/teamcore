-- ============================================================
-- 0002_seasons: Seasons module
-- ============================================================

-- Status enum
DO $$ BEGIN
  CREATE TYPE public.season_status AS ENUM ('upcoming', 'active', 'completed', 'archived');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Ensure seasons.manage permission exists (identity migration seeds a base set;
-- add this one defensively so 0002 is self-contained).
INSERT INTO public.permissions (key, name, module, description)
VALUES ('seasons.manage', 'Manage Seasons', 'seasons', 'Create, edit, archive, and set the current season')
ON CONFLICT (key) DO NOTHING;

-- Grant seasons.manage to admin + coach roles if they exist
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key = 'seasons.manage'
WHERE r.key IN ('admin', 'coach')
ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------
-- Table: seasons
-- ------------------------------------------------------------
CREATE TABLE public.seasons (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         TEXT NOT NULL,
  slug         TEXT NOT NULL,
  start_date   DATE NOT NULL,
  end_date     DATE NOT NULL,
  is_current   BOOLEAN NOT NULL DEFAULT false,
  status       public.season_status NOT NULL DEFAULT 'upcoming',
  notes        TEXT,
  created_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT seasons_date_range_chk CHECK (end_date > start_date)
);

-- GRANTS (required immediately after CREATE TABLE)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seasons TO authenticated;
GRANT ALL ON public.seasons TO service_role;

-- ------------------------------------------------------------
-- Indexes
-- ------------------------------------------------------------
CREATE UNIQUE INDEX seasons_slug_active_uniq
  ON public.seasons (slug) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX seasons_only_one_current
  ON public.seasons ((is_current))
  WHERE is_current = true AND deleted_at IS NULL;

CREATE INDEX seasons_status_idx        ON public.seasons (status) WHERE deleted_at IS NULL;
CREATE INDEX seasons_start_date_idx    ON public.seasons (start_date);
CREATE INDEX seasons_end_date_idx      ON public.seasons (end_date);
CREATE INDEX seasons_deleted_at_idx    ON public.seasons (deleted_at);

-- ------------------------------------------------------------
-- Prevent overlapping non-deleted seasons (validation trigger)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seasons_prevent_overlap()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.seasons s
    WHERE s.id <> NEW.id
      AND s.deleted_at IS NULL
      AND daterange(s.start_date, s.end_date, '[]') && daterange(NEW.start_date, NEW.end_date, '[]')
  ) THEN
    RAISE EXCEPTION 'Season dates overlap with an existing season';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER seasons_prevent_overlap_trg
  BEFORE INSERT OR UPDATE OF start_date, end_date, deleted_at ON public.seasons
  FOR EACH ROW EXECUTE FUNCTION public.seasons_prevent_overlap();

-- ------------------------------------------------------------
-- Auto-update updated_at
-- ------------------------------------------------------------
CREATE TRIGGER update_seasons_updated_at
  BEFORE UPDATE ON public.seasons
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ------------------------------------------------------------
-- Helper: get current season
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_current_season()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.seasons
  WHERE is_current = true AND deleted_at IS NULL
  LIMIT 1;
$$;

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;

-- Any authenticated user can view non-deleted seasons
CREATE POLICY "Authenticated can view seasons"
  ON public.seasons FOR SELECT
  TO authenticated
  USING (deleted_at IS NULL OR public.has_permission(auth.uid(), 'seasons.manage'));

-- Only permitted users can create seasons
CREATE POLICY "Managers can create seasons"
  ON public.seasons FOR INSERT
  TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'seasons.manage'));

-- Only permitted users can update / soft-delete / restore
CREATE POLICY "Managers can update seasons"
  ON public.seasons FOR UPDATE
  TO authenticated
  USING (public.has_permission(auth.uid(), 'seasons.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'seasons.manage'));

-- No hard deletes from clients; service_role bypasses RLS for maintenance.
CREATE POLICY "No hard delete from clients"
  ON public.seasons FOR DELETE
  TO authenticated
  USING (false);
