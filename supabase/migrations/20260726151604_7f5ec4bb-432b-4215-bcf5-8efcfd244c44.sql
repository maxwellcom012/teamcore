-- Revoke EXECUTE from public roles on SECURITY DEFINER helpers that are
-- only used as triggers or cron jobs. They never need to be callable via
-- the Data API (PostgREST) by authenticated or anonymous users.
DO $$
DECLARE
  fn text;
  fns text[] := ARRAY[
    'update_updated_at_column()',
    'log_audit_event()',
    'seasons_prevent_overlap()',
    'injuries_autoclose_on_return()',
    'player_availability_close_previous()',
    'recompute_corrective_assignment_progress()',
    'corrective_assignments_notify_insert()',
    'corrective_assignments_notify_completed()',
    'handle_new_user()',
    'wellness_push_dispatches_cleanup()',
    'presence_signals_cleanup()'
  ];
BEGIN
  FOREACH fn IN ARRAY fns LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%s FROM PUBLIC', fn);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%s FROM anon', fn);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%s FROM authenticated', fn);
  END LOOP;
END $$;
