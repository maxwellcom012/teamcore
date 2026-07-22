
-- Phase 2: Security cleanup
-- 1) Revoke EXECUTE from anon/PUBLIC on SECURITY DEFINER functions.
--    Grant EXECUTE explicitly to authenticated where the client relies on it.

DO $$
DECLARE
  fn RECORD;
BEGIN
  FOR fn IN
    SELECT n.nspname AS schema_name, p.proname AS func_name,
           pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef = true
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %I.%I(%s) FROM PUBLIC, anon',
                   fn.schema_name, fn.func_name, fn.args);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.%I(%s) TO authenticated, service_role',
                   fn.schema_name, fn.func_name, fn.args);
  END LOOP;
END $$;

-- 2) Remove unused permissions (cascades to role_permissions via FK if defined; otherwise clean explicitly)
DELETE FROM public.role_permissions
 WHERE permission_id IN (
   SELECT id FROM public.permissions
   WHERE key IN ('ai.export','audit.export','settings.view','sync.manage','sync.view')
 );

DELETE FROM public.permissions
 WHERE key IN ('ai.export','audit.export','settings.view','sync.manage','sync.view');
