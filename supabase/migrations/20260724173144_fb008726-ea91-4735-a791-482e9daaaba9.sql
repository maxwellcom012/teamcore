
-- F3-2a/b: Harden record_login and touch_activity to use auth.uid()
CREATE OR REPLACE FUNCTION public.record_login(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  caller uuid := auth.uid();
BEGIN
  IF caller IS NULL OR caller <> _user_id THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles
     SET login_count = COALESCE(login_count, 0) + 1,
         last_login_at = now(),
         last_activity_at = now()
   WHERE id = caller;
END;
$$;

CREATE OR REPLACE FUNCTION public.touch_activity(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  caller uuid := auth.uid();
BEGIN
  IF caller IS NULL OR caller <> _user_id THEN
    RETURN;  -- silent no-op for fire-and-forget clients
  END IF;
  UPDATE public.profiles
     SET last_activity_at = now()
   WHERE id = caller;
END;
$$;

-- F3-2c: lock down presence_signals_cleanup to service_role (cron runs as postgres/service_role)
REVOKE EXECUTE ON FUNCTION public.presence_signals_cleanup() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.presence_signals_cleanup() FROM anon;
REVOKE EXECUTE ON FUNCTION public.presence_signals_cleanup() FROM authenticated;

-- F4-1: grant player role the missing self-service permissions
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.key = 'player'
  AND p.key IN ('wellness.submit', 'corrective.view', 'corrective.complete')
ON CONFLICT DO NOTHING;

-- F5-1: TTL cleanup for old wellness_push_dispatches (>30 days)
CREATE OR REPLACE FUNCTION public.wellness_push_dispatches_cleanup()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  DELETE FROM public.wellness_push_dispatches
   WHERE sent_at < now() - interval '30 days';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.wellness_push_dispatches_cleanup() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.wellness_push_dispatches_cleanup() FROM anon;
REVOKE EXECUTE ON FUNCTION public.wellness_push_dispatches_cleanup() FROM authenticated;

-- Schedule daily at 03:15 UTC
SELECT cron.schedule(
  'wellness-push-dispatches-cleanup-daily',
  '15 3 * * *',
  $$SELECT public.wellness_push_dispatches_cleanup();$$
);
