ALTER TABLE public.live_analysis_sequence_steps
  ADD COLUMN IF NOT EXISTS receiver_player_id uuid REFERENCES public.players(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS receiver_position_code text,
  ADD COLUMN IF NOT EXISTS x_end numeric,
  ADD COLUMN IF NOT EXISTS y_end numeric;