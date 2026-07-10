
DROP POLICY IF EXISTS "Insert audit - authenticated" ON public.audit_logs;

REVOKE EXECUTE ON FUNCTION public.log_audit_event() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.log_audit_event() FROM anon;
REVOKE EXECUTE ON FUNCTION public.log_audit_event() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.log_audit_event() TO service_role;
