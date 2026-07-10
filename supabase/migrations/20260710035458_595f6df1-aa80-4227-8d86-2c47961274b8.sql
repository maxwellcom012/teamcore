-- ============================================================
-- 0004_players
-- ============================================================

-- ------------------------------------------------------------
-- Permissions
-- ------------------------------------------------------------
INSERT INTO public.permissions (key, name, module, description) VALUES
  ('players.view',   'View Players',   'players', 'View player roster and profiles'),
  ('players.manage', 'Manage Players', 'players', 'Create, edit, archive player profiles')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key = 'players.manage'
WHERE r.key IN ('admin', 'coach', 'manager')
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key = 'players.view'
WHERE r.key IN ('admin', 'coach', 'manager', 'medical', 'physio', 'analyst')
ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------
-- Enums
-- ------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.player_status AS ENUM ('active', 'injured', 'suspended', 'unavailable');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.preferred_foot AS ENUM ('left', 'right', 'both');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.player_position AS ENUM (
    'GK',
    'CB', 'LB', 'RB', 'LWB', 'RWB',
    'CDM', 'CM', 'CAM', 'LM', 'RM',
    'LW', 'RW', 'CF', 'ST', 'SS'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ============================================================
-- Table: players
-- ============================================================
CREATE TABLE public.players (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Account link (1:1 with a user profile, required)
  profile_id          UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,

  -- Season binding (jersey uniqueness scoped to season)
  season_id           UUID REFERENCES public.seasons(id) ON DELETE SET NULL,

  -- Core info
  first_name          TEXT NOT NULL,
  last_name           TEXT NOT NULL,
  full_name           TEXT GENERATED ALWAYS AS (trim(first_name || ' ' || last_name)) STORED,
  display_name        TEXT,
  date_of_birth       DATE,
  nationality         TEXT,           -- ISO 3166-1 alpha-2, e.g. 'GB', 'BR'
  secondary_nationality TEXT,

  -- Physical
  height_cm           NUMERIC(5,2) CHECK (height_cm IS NULL OR (height_cm > 0 AND height_cm < 260)),
  weight_kg           NUMERIC(5,2) CHECK (weight_kg IS NULL OR (weight_kg > 0 AND weight_kg < 200)),

  -- Play attributes
  preferred_foot      public.preferred_foot,
  primary_position    public.player_position,
  secondary_position  public.player_position,
  jersey_number       SMALLINT CHECK (jersey_number IS NULL OR (jersey_number BETWEEN 1 AND 99)),

  -- Media (storage.objects path in the `player-photos` bucket)
  photo_path          TEXT,

  -- Status
  status              public.player_status NOT NULL DEFAULT 'active',
  joined_at           DATE,
  notes               TEXT,

  -- Soft delete & audit
  created_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at          TIMESTAMPTZ,

  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- GRANTS
GRANT SELECT, INSERT, UPDATE, DELETE ON public.players TO authenticated;
GRANT ALL ON public.players TO service_role;

-- ------------------------------------------------------------
-- Indexes
-- ------------------------------------------------------------
CREATE UNIQUE INDEX players_jersey_per_season_uniq
  ON public.players (season_id, jersey_number)
  WHERE deleted_at IS NULL AND jersey_number IS NOT NULL AND season_id IS NOT NULL;

CREATE INDEX players_jersey_number_idx    ON public.players (jersey_number)    WHERE deleted_at IS NULL;
CREATE INDEX players_primary_position_idx ON public.players (primary_position) WHERE deleted_at IS NULL;
CREATE INDEX players_status_idx           ON public.players (status)           WHERE deleted_at IS NULL;
CREATE INDEX players_season_id_idx        ON public.players (season_id)        WHERE deleted_at IS NULL;
CREATE INDEX players_profile_id_idx       ON public.players (profile_id);
CREATE INDEX players_last_name_idx        ON public.players (last_name)        WHERE deleted_at IS NULL;
CREATE INDEX players_deleted_at_idx       ON public.players (deleted_at);

-- ------------------------------------------------------------
-- updated_at trigger
-- ------------------------------------------------------------
CREATE TRIGGER update_players_updated_at
  BEFORE UPDATE ON public.players
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ------------------------------------------------------------
-- Helper: is_player(user_id) → boolean (does this auth user have a player record?)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_player(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.players
    WHERE profile_id = _user_id AND deleted_at IS NULL
  );
$$;

REVOKE ALL ON FUNCTION public.is_player(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_player(uuid) TO authenticated, service_role;

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;

-- Any signed-in user can view non-deleted players.
-- A player can always view their own record even if soft-deleted (for account context).
CREATE POLICY "View players"
  ON public.players FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    OR profile_id = auth.uid()
    OR public.has_permission(auth.uid(), 'players.manage')
  );

CREATE POLICY "Managers can create players"
  ON public.players FOR INSERT
  TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'players.manage'));

CREATE POLICY "Managers can update players"
  ON public.players FOR UPDATE
  TO authenticated
  USING (public.has_permission(auth.uid(), 'players.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'players.manage'));

CREATE POLICY "No hard delete of players"
  ON public.players FOR DELETE
  TO authenticated
  USING (false);

-- ============================================================
-- Storage policies for the `player-photos` bucket
-- ============================================================

-- Signed-in users can view photos (private bucket → served via signed URL by app)
CREATE POLICY "Authenticated can read player photos"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'player-photos');

CREATE POLICY "Managers can upload player photos"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'player-photos'
    AND public.has_permission(auth.uid(), 'players.manage')
  );

CREATE POLICY "Managers can update player photos"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'player-photos'
    AND public.has_permission(auth.uid(), 'players.manage')
  )
  WITH CHECK (
    bucket_id = 'player-photos'
    AND public.has_permission(auth.uid(), 'players.manage')
  );

CREATE POLICY "Managers can delete player photos"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'player-photos'
    AND public.has_permission(auth.uid(), 'players.manage')
  );
