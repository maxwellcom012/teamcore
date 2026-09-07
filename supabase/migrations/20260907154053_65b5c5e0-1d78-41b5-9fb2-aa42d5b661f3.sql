CREATE TABLE public.match_event_revisions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  event_id uuid NOT NULL,
  revision integer NOT NULL,
  operation text NOT NULL CHECK (operation IN ('insert','update','soft_delete','restore')),
  snapshot jsonb NOT NULL,
  previous jsonb,
  changed_fields text[] NOT NULL DEFAULT '{}',
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX match_event_revisions_match_idx ON public.match_event_revisions (match_id, changed_at DESC);
CREATE INDEX match_event_revisions_event_idx ON public.match_event_revisions (event_id, revision DESC);
CREATE UNIQUE INDEX match_event_revisions_event_rev_idx ON public.match_event_revisions (event_id, revision);

GRANT SELECT ON public.match_event_revisions TO authenticated;
GRANT ALL ON public.match_event_revisions TO service_role;

ALTER TABLE public.match_event_revisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Analysts can view match event history"
ON public.match_event_revisions FOR SELECT TO authenticated
USING (
  public.has_permission(auth.uid(), 'match_analysis.view')
  OR public.has_permission(auth.uid(), 'match_analysis.tag')
  OR public.has_permission(auth.uid(), 'match_analysis.manage')
  OR public.has_permission(auth.uid(), 'match_analysis.review')
);

CREATE OR REPLACE FUNCTION public.match_events_record_revision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _op text;
  _prev jsonb;
  _next jsonb;
  _fields text[] := '{}';
  _rev integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    _op := 'insert';
    _prev := NULL;
    _next := to_jsonb(NEW);
  ELSE
    _prev := to_jsonb(OLD);
    _next := to_jsonb(NEW);
    IF _prev = _next THEN
      RETURN NEW;
    END IF;
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      _op := 'soft_delete';
    ELSIF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
      _op := 'restore';
    ELSE
      _op := 'update';
    END IF;
    SELECT coalesce(array_agg(key ORDER BY key), '{}')
      INTO _fields
      FROM jsonb_each(_next) AS n(key, value)
     WHERE _prev -> n.key IS DISTINCT FROM n.value;
  END IF;

  SELECT coalesce(max(revision), 0) + 1 INTO _rev
    FROM public.match_event_revisions WHERE event_id = NEW.id;

  INSERT INTO public.match_event_revisions
    (match_id, event_id, revision, operation, snapshot, previous, changed_fields, changed_by)
  VALUES (NEW.match_id, NEW.id, _rev, _op, _next, _prev, _fields, auth.uid());

  RETURN NEW;
END;
$$;

CREATE TRIGGER match_events_record_revision_trg
AFTER INSERT OR UPDATE ON public.match_events
FOR EACH ROW EXECUTE FUNCTION public.match_events_record_revision();

-- Baseline snapshot of every event that already exists, so historical matches
-- have a restorable original version from today onward.
INSERT INTO public.match_event_revisions
  (match_id, event_id, revision, operation, snapshot, previous, changed_fields, changed_by, changed_at)
SELECT e.match_id, e.id, 1, 'insert', to_jsonb(e), NULL, '{}', e.tagged_by, coalesce(e.created_at, now())
FROM public.match_events e
ON CONFLICT DO NOTHING;