CREATE OR REPLACE FUNCTION public.reset_club_data()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Operational logs
  DELETE FROM public.audit_logs;
  DELETE FROM public.sync_conflicts;
  DELETE FROM public.sync_queue;
  DELETE FROM public.presence_signals;
  DELETE FROM public.wellness_push_dispatches;
  DELETE FROM public.notifications;
  DELETE FROM public.ai_alerts;
  DELETE FROM public.announcements;

  -- Match domain (children first)
  DELETE FROM public.match_events;
  DELETE FROM public.match_possessions;
  DELETE FROM public.match_player_stats;
  DELETE FROM public.match_participations;
  DELETE FROM public.match_squads;
  DELETE FROM public.match_time_breakdown_actions;
  DELETE FROM public.matches;

  -- Attendance
  DELETE FROM public.attendance_records;
  DELETE FROM public.attendance_sessions;

  -- Wellness submissions (questions preserved)
  DELETE FROM public.wellness_answers;
  DELETE FROM public.wellness_submissions;

  -- sRPE
  DELETE FROM public.srpe_submissions;

  -- Corrective assignments (LIBRARY preserved: exercises, programs, program_exercises)
  DELETE FROM public.corrective_assignment_progress;
  DELETE FROM public.corrective_assignments;

  -- Injuries & availability
  DELETE FROM public.player_availability;
  DELETE FROM public.injuries;

  -- Players last
  DELETE FROM public.players;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_club_data() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reset_club_data() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_club_data() TO service_role;