-- Players may read video source rows for matches they participated in, so they
-- can watch complete team video (chances, goals, set pieces) for their own
-- matches. This mirrors the existing players_view_own_matches policy and is
-- independent of individual-stat access. Staff policies are unchanged.
-- Rollback: DROP POLICY IF EXISTS players_view_own_match_video_sources ON public.match_video_sources;
CREATE POLICY players_view_own_match_video_sources
ON public.match_video_sources
FOR SELECT
TO authenticated
USING (
  is_module_active('match_analysis'::module_key)
  AND EXISTS (
    SELECT 1
    FROM public.match_participations mp
    JOIN public.players p ON p.id = mp.player_id
    WHERE mp.match_id = match_video_sources.match_id
      AND mp.deleted_at IS NULL
      AND p.profile_id = auth.uid()
      AND p.deleted_at IS NULL
  )
);