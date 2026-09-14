ALTER TABLE public.clip_exports
  ADD COLUMN IF NOT EXISTS ready_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS items jsonb,
  ADD COLUMN IF NOT EXISTS device_id text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE TRIGGER clip_exports_touch
BEFORE UPDATE ON public.clip_exports
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();