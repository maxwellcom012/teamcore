CREATE OR REPLACE FUNCTION public.get_current_availability(_player_id uuid)
RETURNS public.availability_state LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NOT (
 EXISTS (SELECT 1 FROM public.players p WHERE p.id=_player_id AND p.profile_id=auth.uid() AND p.deleted_at IS NULL)
 OR public.has_permission(auth.uid(),'availability.view') OR public.has_permission(auth.uid(),'availability.manage')
 OR public.has_permission(auth.uid(),'players.view') OR public.has_permission(auth.uid(),'players.manage')
 OR public.has_permission(auth.uid(),'attendance.view') OR public.has_permission(auth.uid(),'attendance.manage')
 OR public.has_permission(auth.uid(),'injuries.view') OR public.has_permission(auth.uid(),'injuries.manage')
 ) THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF auth.uid() IS NULL AND COALESCE(auth.role(),'') NOT IN ('service_role','') THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 RETURN (SELECT state FROM public.player_availability WHERE player_id=_player_id AND deleted_at IS NULL AND effective_to IS NULL ORDER BY effective_from DESC LIMIT 1);
END; $$;
CREATE OR REPLACE FUNCTION public.player_has_open_injury(_player_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NOT (
 EXISTS (SELECT 1 FROM public.players p WHERE p.id=_player_id AND p.profile_id=auth.uid() AND p.deleted_at IS NULL)
 OR public.has_permission(auth.uid(),'injuries.view') OR public.has_permission(auth.uid(),'injuries.manage')
 OR public.has_permission(auth.uid(),'players.view') OR public.has_permission(auth.uid(),'players.manage')
 OR public.has_permission(auth.uid(),'availability.view') OR public.has_permission(auth.uid(),'availability.manage')
 OR public.has_permission(auth.uid(),'attendance.view') OR public.has_permission(auth.uid(),'attendance.manage')
 ) THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF auth.uid() IS NULL AND COALESCE(auth.role(),'') NOT IN ('service_role','') THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 RETURN EXISTS (SELECT 1 FROM public.injuries WHERE player_id=_player_id AND deleted_at IS NULL AND status IN ('active','recovering'));
END; $$;
REVOKE ALL ON FUNCTION public.get_current_availability(uuid), public.player_has_open_injury(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_current_availability(uuid), public.player_has_open_injury(uuid) TO authenticated, service_role;