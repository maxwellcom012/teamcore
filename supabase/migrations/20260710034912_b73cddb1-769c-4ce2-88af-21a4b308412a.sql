REVOKE ALL ON FUNCTION public.get_current_season() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_current_season() TO authenticated, service_role;