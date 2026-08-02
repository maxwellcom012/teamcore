ALTER TABLE public.attendance_sessions
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS ended_at timestamptz,
  ADD COLUMN IF NOT EXISTS live_state text NOT NULL DEFAULT 'not_started',
  ADD COLUMN IF NOT EXISTS accumulated_seconds integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_resumed_at timestamptz;

ALTER TABLE public.attendance_sessions
  DROP CONSTRAINT IF EXISTS attendance_sessions_live_state_check;

ALTER TABLE public.attendance_sessions
  ADD CONSTRAINT attendance_sessions_live_state_check
  CHECK (live_state IN ('not_started','running','paused','ended'));

CREATE UNIQUE INDEX IF NOT EXISTS attendance_sessions_one_running_idx
  ON public.attendance_sessions ((true))
  WHERE live_state = 'running' AND deleted_at IS NULL;