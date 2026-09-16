CREATE OR REPLACE FUNCTION public.match_events_sync_score()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.event_type IN ('goal', 'own_goal', 'penalty', 'conceded_goal', 'shot') THEN
      PERFORM public.recompute_match_score(NEW.match_id);
    END IF;
    RETURN NULL;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.event_type IN ('goal', 'own_goal', 'penalty', 'conceded_goal', 'shot') THEN
      PERFORM public.recompute_match_score(OLD.match_id);
    END IF;
    RETURN NULL;
  END IF;

  IF OLD.event_type IN ('goal', 'own_goal', 'penalty', 'conceded_goal', 'shot')
     OR NEW.event_type IN ('goal', 'own_goal', 'penalty', 'conceded_goal', 'shot') THEN
    PERFORM public.recompute_match_score(NEW.match_id);
    IF OLD.match_id IS DISTINCT FROM NEW.match_id THEN
      PERFORM public.recompute_match_score(OLD.match_id);
    END IF;
  END IF;
  RETURN NULL;
END;
$function$;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id FROM public.matches WHERE deleted_at IS NULL LOOP
    PERFORM public.recompute_match_score(r.id);
  END LOOP;
END $$;
