CREATE OR REPLACE FUNCTION public.player_match_access(_user_id uuid, _match_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
SELECT (auth.uid() = _user_id OR auth.role() = 'service_role')
AND public.is_module_active('match_analysis'::public.module_key)
AND EXISTS (
 SELECT 1 FROM public.matches m JOIN public.players p ON p.profile_id = _user_id
 JOIN public.profiles pr ON pr.id = p.profile_id
 WHERE m.id = _match_id AND m.deleted_at IS NULL AND p.deleted_at IS NULL AND pr.status = 'active'
 AND (EXISTS (SELECT 1 FROM public.match_participations mp WHERE mp.match_id=m.id AND mp.player_id=p.id AND mp.deleted_at IS NULL)
 OR EXISTS (SELECT 1 FROM public.match_squads ms WHERE ms.match_id=m.id AND ms.player_id=p.id AND ms.deleted_at IS NULL AND ms.role <> 'not_in_squad'))
);
$$;
REVOKE ALL ON FUNCTION public.player_match_access(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_match_access(uuid,uuid) TO authenticated, service_role;
ALTER POLICY players_view_own_matches ON public.matches USING (public.player_match_access(auth.uid(), id));
-- Raw event rows include related teammate identity, notes and coordinates. Self
-- analysis remains available through a sanitized authenticated RPC instead.
ALTER POLICY players_view_own_match_events ON public.match_events USING (false);
CREATE OR REPLACE FUNCTION public.my_private_match_events(_match_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
SELECT COALESCE(jsonb_agg(jsonb_build_object(
 'id',e.id,'match_id',e.match_id,'event_type',e.event_type,'outcome',e.outcome,
 'player_id',e.player_id,'related_player_id',NULL,'possession_id',NULL,
 'period',e.period,'side',e.side,'minute',e.minute,'second',e.second,
 'x_start',e.x_start,'y_start',e.y_start,'x_end',e.x_end,'y_end',e.y_end,
 'body_part',e.body_part,'set_piece',e.set_piece,'tags',e.tags,
 'video_source_id',e.video_source_id,'video_start_ms',e.video_start_ms,'video_end_ms',e.video_end_ms
) ORDER BY e.match_id,e.id),'[]'::jsonb)
FROM public.match_events e JOIN public.players p ON p.id=e.player_id
WHERE p.profile_id=auth.uid() AND p.deleted_at IS NULL AND e.deleted_at IS NULL
AND (_match_id IS NULL OR e.match_id=_match_id)
AND public.player_match_access(auth.uid(),e.match_id);
$$;
REVOKE ALL ON FUNCTION public.my_private_match_events(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_private_match_events(uuid) TO authenticated, service_role;