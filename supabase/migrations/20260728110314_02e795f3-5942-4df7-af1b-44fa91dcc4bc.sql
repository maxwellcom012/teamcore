REVOKE EXECUTE ON FUNCTION public.get_public_branding() FROM authenticated, anon, PUBLIC;

CREATE OR REPLACE FUNCTION public.get_profile_status(_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT status::text FROM public.profiles
   WHERE id = _user_id
     AND (auth.uid() = _user_id OR public.has_permission(auth.uid(), 'users.manage'));
$function$;

CREATE OR REPLACE FUNCTION public.get_wellness_compliance(_player_id uuid, _from date, _to date)
 RETURNS TABLE(day date, submitted boolean, heartbeat_count integer, push_dispatched integer, push_delivered integer, classification text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (
    public.has_permission(auth.uid(), 'wellness.view')
    OR public.has_permission(auth.uid(), 'wellness.manage')
    OR EXISTS (SELECT 1 FROM public.players p WHERE p.id = _player_id AND p.profile_id = auth.uid())
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH days AS (
    SELECT generate_series(_from, _to, INTERVAL '1 day')::date AS day
  ),
  player AS (
    SELECT id, profile_id FROM public.players WHERE id = _player_id
  ),
  subs AS (
    SELECT submission_date::date AS day
    FROM public.wellness_submissions
    WHERE player_id = _player_id
      AND submission_date BETWEEN _from AND _to
  ),
  hb AS (
    SELECT occurred_at::date AS day, COUNT(*)::int AS cnt
    FROM public.presence_signals ps
    JOIN player pl ON pl.profile_id = ps.profile_id
    WHERE ps.signal_type = 'heartbeat'
      AND ps.occurred_at::date BETWEEN _from AND _to
    GROUP BY 1
  ),
  disp AS (
    SELECT window_date AS day,
           COUNT(*)::int AS sent,
           COUNT(delivered_at)::int AS delivered
    FROM public.wellness_push_dispatches
    WHERE player_id = _player_id
      AND window_date BETWEEN _from AND _to
    GROUP BY 1
  ),
  has_sub AS (
    SELECT EXISTS (SELECT 1 FROM public.push_subscriptions ps
                   JOIN player pl ON pl.profile_id = ps.user_id
                   WHERE ps.deleted_at IS NULL) AS enabled
  )
  SELECT
    d.day,
    (s.day IS NOT NULL) AS submitted,
    COALESCE(hb.cnt, 0) AS heartbeat_count,
    COALESCE(disp.sent, 0) AS push_dispatched,
    COALESCE(disp.delivered, 0) AS push_delivered,
    CASE
      WHEN s.day IS NOT NULL THEN 'green'
      WHEN NOT (SELECT enabled FROM has_sub) THEN 'unknown'
      WHEN COALESCE(disp.delivered, 0) > 0 THEN 'red'
      WHEN COALESCE(hb.cnt, 0) > 0 THEN 'yellow'
      ELSE 'gray'
    END AS classification
  FROM days d
  LEFT JOIN subs s ON s.day = d.day
  LEFT JOIN hb ON hb.day = d.day
  LEFT JOIN disp ON disp.day = d.day
  ORDER BY d.day;
END;
$function$;