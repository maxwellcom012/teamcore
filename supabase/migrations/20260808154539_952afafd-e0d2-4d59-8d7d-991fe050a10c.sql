ALTER TYPE public.match_event_type ADD VALUE IF NOT EXISTS 'conceded_goal';

CREATE OR REPLACE FUNCTION public.recompute_match_score(_match_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_own int;
  v_opp int;
  v_pen_own int;
  v_pen_opp int;
  v_conceded int;
BEGIN
  SELECT
    COUNT(*) FILTER (WHERE (event_type = 'goal' AND side = 'own')
                        OR (event_type = 'own_goal' AND side = 'opponent')),
    COUNT(*) FILTER (WHERE (event_type = 'goal' AND side = 'opponent')
                        OR (event_type = 'own_goal' AND side = 'own'))
  INTO v_own, v_opp
  FROM public.match_events
  WHERE match_id = _match_id
    AND deleted_at IS NULL
    AND event_type IN ('goal', 'own_goal');

  SELECT COUNT(*) INTO v_pen_own
  FROM public.match_events p
  WHERE p.match_id = _match_id
    AND p.deleted_at IS NULL
    AND p.event_type = 'penalty'
    AND p.outcome = 'successful'
    AND p.side = 'own'
    AND NOT EXISTS (
      SELECT 1 FROM public.match_events g
      WHERE g.match_id = p.match_id
        AND g.deleted_at IS NULL
        AND g.event_type = 'goal'
        AND g.side = 'own'
        AND abs((g.minute * 60 + g.second) - (p.minute * 60 + p.second)) <= 10
    );

  SELECT COUNT(*) INTO v_pen_opp
  FROM public.match_events p
  WHERE p.match_id = _match_id
    AND p.deleted_at IS NULL
    AND p.event_type = 'penalty'
    AND p.outcome = 'successful'
    AND p.side = 'opponent'
    AND NOT EXISTS (
      SELECT 1 FROM public.match_events g
      WHERE g.match_id = p.match_id
        AND g.deleted_at IS NULL
        AND g.event_type = 'goal'
        AND g.side = 'opponent'
        AND abs((g.minute * 60 + g.second) - (p.minute * 60 + p.second)) <= 10
    );

  -- Conceded goals tagged explicitly. De-duplicated against opponent goal /
  -- successful opponent penalty rows within +/-10s (same goal tagged twice).
  SELECT COUNT(*) INTO v_conceded
  FROM public.match_events c
  WHERE c.match_id = _match_id
    AND c.deleted_at IS NULL
    AND c.event_type = 'conceded_goal'
    AND NOT EXISTS (
      SELECT 1 FROM public.match_events o
      WHERE o.match_id = c.match_id
        AND o.deleted_at IS NULL
        AND (
          (o.event_type = 'goal' AND o.side = 'opponent')
          OR (o.event_type = 'own_goal' AND o.side = 'own')
          OR (o.event_type = 'penalty' AND o.side = 'opponent' AND o.outcome = 'successful')
        )
        AND abs((o.minute * 60 + o.second) - (c.minute * 60 + c.second)) <= 10
    );

  UPDATE public.matches
     SET score_own = v_own + v_pen_own,
         score_opponent = v_opp + v_pen_opp + v_conceded,
         updated_at = now()
   WHERE id = _match_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.match_events_sync_score()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.event_type IN ('goal', 'own_goal', 'penalty', 'conceded_goal') THEN
      PERFORM public.recompute_match_score(NEW.match_id);
    END IF;
    RETURN NULL;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.event_type IN ('goal', 'own_goal', 'penalty', 'conceded_goal') THEN
      PERFORM public.recompute_match_score(OLD.match_id);
    END IF;
    RETURN NULL;
  END IF;

  IF OLD.event_type IN ('goal', 'own_goal', 'penalty', 'conceded_goal')
     OR NEW.event_type IN ('goal', 'own_goal', 'penalty', 'conceded_goal') THEN
    PERFORM public.recompute_match_score(NEW.match_id);
    IF OLD.match_id IS DISTINCT FROM NEW.match_id THEN
      PERFORM public.recompute_match_score(OLD.match_id);
    END IF;
  END IF;
  RETURN NULL;
END;
$function$;