-- ============================================================
-- 0005_injuries
-- ============================================================

-- ------------------------------------------------------------
-- Permissions
-- ------------------------------------------------------------
INSERT INTO public.permissions (key, name, module, description) VALUES
  ('injuries.view',   'View Injuries',   'injuries', 'View injury records'),
  ('injuries.manage', 'Manage Injuries', 'injuries', 'Create, edit, close, and archive injury records')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key = 'injuries.manage'
WHERE r.key IN ('admin', 'medical', 'physio')
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key = 'injuries.view'
WHERE r.key IN ('admin', 'medical', 'physio', 'coach', 'manager')
ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------
-- Enums
-- ------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.injury_severity AS ENUM ('minor', 'moderate', 'severe', 'season_ending');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.injury_status AS ENUM ('active', 'recovering', 'resolved', 'chronic');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.body_side AS ENUM ('left', 'right', 'both', 'central', 'unspecified');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ============================================================
-- Table: injuries
-- ============================================================
CREATE TABLE public.injuries (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  player_id             UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  season_id             UUID REFERENCES public.seasons(id) ON DELETE SET NULL,

  -- Free-form classification (clubs choose their own terminology)
  injury_type           TEXT NOT NULL,
  body_area             TEXT,
  body_side             public.body_side NOT NULL DEFAULT 'unspecified',
  mechanism             TEXT,

  severity              public.injury_severity NOT NULL DEFAULT 'minor',
  status                public.injury_status   NOT NULL DEFAULT 'active',

  -- Timeline
  injured_on            DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_return_date  DATE,
  actual_return_date    DATE,

  notes                 TEXT,

  -- Reporting / audit
  reported_by           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_by            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at            TIMESTAMPTZ,

  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT injuries_return_after_injured_chk
    CHECK (actual_return_date IS NULL OR actual_return_date >= injured_on),
  CONSTRAINT injuries_expected_after_injured_chk
    CHECK (expected_return_date IS NULL OR expected_return_date >= injured_on)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.injuries TO authenticated;
GRANT ALL ON public.injuries TO service_role;

-- ------------------------------------------------------------
-- Indexes
-- ------------------------------------------------------------
CREATE INDEX injuries_player_id_idx      ON public.injuries (player_id)        WHERE deleted_at IS NULL;
CREATE INDEX injuries_season_id_idx      ON public.injuries (season_id)        WHERE deleted_at IS NULL;
CREATE INDEX injuries_status_idx         ON public.injuries (status)           WHERE deleted_at IS NULL;
CREATE INDEX injuries_severity_idx       ON public.injuries (severity)         WHERE deleted_at IS NULL;
CREATE INDEX injuries_injured_on_idx     ON public.injuries (injured_on)       WHERE deleted_at IS NULL;
CREATE INDEX injuries_open_by_player_idx
  ON public.injuries (player_id)
  WHERE deleted_at IS NULL AND status IN ('active', 'recovering');
CREATE INDEX injuries_deleted_at_idx     ON public.injuries (deleted_at);

-- ------------------------------------------------------------
-- updated_at trigger
-- ------------------------------------------------------------
CREATE TRIGGER update_injuries_updated_at
  BEFORE UPDATE ON public.injuries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ------------------------------------------------------------
-- Auto-close: when actual_return_date is set, flip status to 'resolved'
-- (only if still in an open state; leaves chronic alone)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.injuries_autoclose_on_return()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.actual_return_date IS NOT NULL
     AND (OLD.actual_return_date IS DISTINCT FROM NEW.actual_return_date)
     AND NEW.status IN ('active', 'recovering') THEN
    NEW.status := 'resolved';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER injuries_autoclose_trg
  BEFORE UPDATE OF actual_return_date ON public.injuries
  FOR EACH ROW EXECUTE FUNCTION public.injuries_autoclose_on_return();

-- ------------------------------------------------------------
-- Helper: does this player have an open injury?
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.player_has_open_injury(_player_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.injuries
    WHERE player_id = _player_id
      AND deleted_at IS NULL
      AND status IN ('active', 'recovering')
  );
$$;

REVOKE ALL ON FUNCTION public.player_has_open_injury(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_has_open_injury(uuid) TO authenticated, service_role;

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
ALTER TABLE public.injuries ENABLE ROW LEVEL SECURITY;

-- View: staff with injuries.view see all non-deleted; a player sees their own only.
CREATE POLICY "Staff view injuries; players view own"
  ON public.injuries FOR SELECT
  TO authenticated
  USING (
    (deleted_at IS NULL AND public.has_permission(auth.uid(), 'injuries.view'))
    OR public.has_permission(auth.uid(), 'injuries.manage')
    OR EXISTS (
      SELECT 1 FROM public.players p
      WHERE p.id = injuries.player_id
        AND p.profile_id = auth.uid()
    )
  );

CREATE POLICY "Managers can create injuries"
  ON public.injuries FOR INSERT
  TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'injuries.manage'));

CREATE POLICY "Managers can update injuries"
  ON public.injuries FOR UPDATE
  TO authenticated
  USING (public.has_permission(auth.uid(), 'injuries.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'injuries.manage'));

CREATE POLICY "No hard delete of injuries"
  ON public.injuries FOR DELETE
  TO authenticated
  USING (false);
