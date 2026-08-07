-- 1) Fix phantom player with blank display name (profile: Derrick / otangaderrick13@gmail.com)
UPDATE public.players
SET display_name = 'Derrick Otanga', updated_at = now()
WHERE id = '810efe33-39fe-4f5d-b38a-7b4068b7d452' AND display_name IS NULL;

-- 2) Remove contradictory substitution pair in BISHEMA FC match (same player out+in at 54', no related player)
DELETE FROM public.match_events
WHERE match_id = 'f18581ab-4c46-42a2-b6f6-318cb67e83ef'
  AND event_type IN ('substitution_in','substitution_out')
  AND minute = 54
  AND player_id = 'e743b2ac-66d2-40e8-92d7-a9ccd5a18f38'
  AND related_player_id IS NULL;

-- 3) Permanently purge trashed matches and all their related data
--    (this also removes the 6 leftover yellow_card events, all of which live in trashed matches)
DELETE FROM public.match_events WHERE match_id IN (SELECT id FROM public.matches WHERE deleted_at IS NOT NULL);
DELETE FROM public.match_participations WHERE match_id IN (SELECT id FROM public.matches WHERE deleted_at IS NOT NULL);
DELETE FROM public.match_player_stats WHERE match_id IN (SELECT id FROM public.matches WHERE deleted_at IS NOT NULL);
DELETE FROM public.match_possessions WHERE match_id IN (SELECT id FROM public.matches WHERE deleted_at IS NOT NULL);
DELETE FROM public.match_time_breakdown_actions WHERE match_id IN (SELECT id FROM public.matches WHERE deleted_at IS NOT NULL);
DELETE FROM public.match_squads WHERE match_id IN (SELECT id FROM public.matches WHERE deleted_at IS NOT NULL);
DELETE FROM public.matches WHERE deleted_at IS NOT NULL;

-- 4a) Backfill participations: squad starters play the full match
INSERT INTO public.match_participations
  (id, match_id, player_id, squad_player_id, position, is_starter, minute_in, minute_out, minutes_played, is_captain, created_at, updated_at)
SELECT gen_random_uuid(), ms.match_id, ms.player_id, ms.id, ms.position_code, true, 0, NULL,
       COALESCE(m.duration_minutes, 90), COALESCE(ms.is_captain, false), now(), now()
FROM public.match_squads ms
JOIN public.matches m ON m.id = ms.match_id AND m.deleted_at IS NULL
WHERE ms.deleted_at IS NULL
  AND ms.role = 'starter'
  AND NOT EXISTS (
    SELECT 1 FROM public.match_participations mp
    WHERE mp.match_id = ms.match_id AND mp.player_id = ms.player_id
  );

-- 4b) Backfill participations: players with recorded own-team events who are not in the squad
--     are added as substitutes, entering at their first recorded event minute
INSERT INTO public.match_participations
  (id, match_id, player_id, squad_player_id, position, is_starter, minute_in, minute_out, minutes_played, is_captain, created_at, updated_at)
SELECT gen_random_uuid(), e.match_id, e.player_id, NULL, NULL, false,
       MIN(e.minute)::int, NULL,
       GREATEST(COALESCE(m.duration_minutes, 90) - LEAST(MIN(e.minute), 89), 1),
       false, now(), now()
FROM public.match_events e
JOIN public.matches m ON m.id = e.match_id AND m.deleted_at IS NULL
WHERE e.side = 'own'
  AND e.player_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.match_squads ms
    WHERE ms.match_id = e.match_id AND ms.player_id = e.player_id AND ms.deleted_at IS NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.match_participations mp
    WHERE mp.match_id = e.match_id AND mp.player_id = e.player_id
  )
GROUP BY e.match_id, e.player_id, m.duration_minutes;

-- 5) Sync squad minutes for starters to match the backfilled participations
UPDATE public.match_squads ms
SET minutes_played = COALESCE(m.duration_minutes, 90),
    minute_on = COALESCE(ms.minute_on, 0),
    updated_at = now()
FROM public.matches m
WHERE m.id = ms.match_id
  AND m.deleted_at IS NULL
  AND ms.deleted_at IS NULL
  AND ms.role = 'starter'
  AND (ms.minutes_played IS NULL OR ms.minutes_played = 0);