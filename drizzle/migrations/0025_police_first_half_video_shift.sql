-- One-off data correction: POLICE FC 1st half was re-linked to a trimmed video
-- (pre-match studio removed, kickoff now ~2s in instead of ~9:08).
-- Shift every first-half event by 546s so clips and match minutes line up.
-- Guarded so it can only run once.
DO $$
DECLARE
  v_match uuid := '2492b5f6-f654-4720-933c-f7b6975e9b5b';
  v_shift integer := 546000;
  v_min integer;
BEGIN
  SELECT min(video_start_ms) INTO v_min FROM public.match_events
   WHERE match_id = v_match AND period = 'first_half';
  IF v_min IS NULL OR v_min < 540000 THEN
    RETURN;
  END IF;
  UPDATE public.match_events
     SET video_start_ms = greatest(0, video_start_ms - v_shift),
         video_end_ms = CASE WHEN video_end_ms IS NULL THEN NULL ELSE greatest(0, video_end_ms - v_shift) END,
         minute = (greatest(0, (minute * 60 + second) * 1000 - v_shift) / 1000) / 60,
         second = (greatest(0, (minute * 60 + second) * 1000 - v_shift) / 1000) % 60,
         video_source_id = 'cce2e3e7-ea3a-415f-be3c-5d02044dad81'
   WHERE match_id = v_match AND period = 'first_half';
END $$;
