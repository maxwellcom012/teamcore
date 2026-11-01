-- Players reach match video through the participation-gated server function
-- listMyVideoSources and the authenticated video proxy; a direct RLS SELECT
-- would expose raw source_url values over the Data API unnecessarily.
DROP POLICY IF EXISTS players_view_own_match_video_sources ON public.match_video_sources;