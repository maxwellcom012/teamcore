-- Players can view matches they participated in (needed for My Stats / My Maps)
CREATE POLICY "players_view_own_matches" ON public.matches
FOR SELECT TO authenticated
USING (
  is_module_active('match_analysis'::module_key)
  AND deleted_at IS NULL
  AND EXISTS (
    SELECT 1 FROM public.match_participations mp
    JOIN public.players p ON p.id = mp.player_id
    WHERE mp.match_id = matches.id
      AND mp.deleted_at IS NULL
      AND p.profile_id = auth.uid()
      AND p.deleted_at IS NULL
  )
);

-- Players can view ONLY their own participation rows
CREATE POLICY "players_view_own_participation" ON public.match_participations
FOR SELECT TO authenticated
USING (
  is_module_active('match_analysis'::module_key)
  AND deleted_at IS NULL
  AND player_id IN (
    SELECT id FROM public.players WHERE profile_id = auth.uid() AND deleted_at IS NULL
  )
);

-- Players can view ONLY events where they are the actor or related actor
CREATE POLICY "players_view_own_match_events" ON public.match_events
FOR SELECT TO authenticated
USING (
  is_module_active('match_analysis'::module_key)
  AND deleted_at IS NULL
  AND (
    player_id IN (
      SELECT id FROM public.players WHERE profile_id = auth.uid() AND deleted_at IS NULL
    )
    OR related_player_id IN (
      SELECT id FROM public.players WHERE profile_id = auth.uid() AND deleted_at IS NULL
    )
  )
);