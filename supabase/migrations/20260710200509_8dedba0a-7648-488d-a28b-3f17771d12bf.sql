-- Enforce at most one open availability row per player (deduped across active rows).
CREATE UNIQUE INDEX IF NOT EXISTS player_availability_one_open_per_player
  ON public.player_availability (player_id)
  WHERE effective_to IS NULL AND deleted_at IS NULL;