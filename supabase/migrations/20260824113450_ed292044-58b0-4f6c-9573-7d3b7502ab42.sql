CREATE TABLE public.match_video_sources (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  period public.match_period NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('local_file','url','server')),
  source_url TEXT,
  file_name TEXT,
  file_size BIGINT,
  mime_type TEXT,
  duration_ms INTEGER,
  clock_offset_ms INTEGER NOT NULL DEFAULT 0,
  label TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (match_id, period)
);

CREATE INDEX idx_match_video_sources_match ON public.match_video_sources(match_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_video_sources TO authenticated;
GRANT ALL ON public.match_video_sources TO service_role;

ALTER TABLE public.match_video_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "match_video_sources_view" ON public.match_video_sources
  FOR SELECT TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.view'));

CREATE POLICY "match_video_sources_insert" ON public.match_video_sources
  FOR INSERT TO authenticated
  WITH CHECK (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.tag'));

CREATE POLICY "match_video_sources_update" ON public.match_video_sources
  FOR UPDATE TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.tag'))
  WITH CHECK (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.tag'));

CREATE POLICY "match_video_sources_delete" ON public.match_video_sources
  FOR DELETE TO authenticated
  USING (public.is_module_active('match_analysis') AND public.has_permission(auth.uid(), 'match_analysis.tag'));

CREATE TRIGGER update_match_video_sources_updated_at
  BEFORE UPDATE ON public.match_video_sources
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.match_events
  ADD COLUMN IF NOT EXISTS video_source_id UUID REFERENCES public.match_video_sources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS video_start_ms INTEGER,
  ADD COLUMN IF NOT EXISTS video_end_ms INTEGER,
  ADD COLUMN IF NOT EXISTS video_duration_ms INTEGER;