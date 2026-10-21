CREATE TABLE public.match_event_snapshots (
  match_id uuid PRIMARY KEY,
  schema_version integer NOT NULL,
  event_count integer NOT NULL,
  events jsonb NOT NULL,
  built_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.match_event_snapshots TO service_role;
ALTER TABLE public.match_event_snapshots ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.invalidate_match_event_snapshot()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') THEN
    DELETE FROM public.match_event_snapshots WHERE match_id = OLD.match_id;
  END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN
    DELETE FROM public.match_event_snapshots WHERE match_id = NEW.match_id;
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.invalidate_match_event_snapshot() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_match_events_invalidate_snapshot
AFTER INSERT OR UPDATE OR DELETE ON public.match_events
FOR EACH ROW EXECUTE FUNCTION public.invalidate_match_event_snapshot();