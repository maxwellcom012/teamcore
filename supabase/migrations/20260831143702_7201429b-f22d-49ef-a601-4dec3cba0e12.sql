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
  v_shot_goal_own int;
  v_shot_goal_opp int;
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

  -- Shots tagged with the football result "Goal". De-duplicated against a
  -- dedicated goal row on the same side within +/-10s (same goal tagged twice).
  SELECT
    COUNT(*) FILTER (WHERE s.side = 'own'),
    COUNT(*) FILTER (WHERE s.side = 'opponent')
  INTO v_shot_goal_own, v_shot_goal_opp
  FROM public.match_events s
  WHERE s.match_id = _match_id
    AND s.deleted_at IS NULL
    AND s.event_type = 'shot'
    AND s.outcome = 'goal'
    AND NOT EXISTS (
      SELECT 1 FROM public.match_events g
      WHERE g.match_id = s.match_id
        AND g.deleted_at IS NULL
        AND g.event_type = 'goal'
        AND g.side = s.side
        AND abs((g.minute * 60 + g.second) - (s.minute * 60 + s.second)) <= 10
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
          OR (o.event_type = 'shot' AND o.side = 'opponent' AND o.outcome = 'goal')
        )
        AND abs((o.minute * 60 + o.second) - (c.minute * 60 + c.second)) <= 10
    );

  UPDATE public.matches
     SET score_own = v_own + v_pen_own + v_shot_goal_own,
         score_opponent = v_opp + v_pen_opp + v_conceded + v_shot_goal_opp,
         updated_at = now()
   WHERE id = _match_id;
END;
$function$;