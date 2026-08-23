CREATE TABLE public.match_workspace_layouts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  layout JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT match_workspace_layouts_unique UNIQUE (match_id, user_id)
);

CREATE INDEX idx_match_workspace_layouts_user ON public.match_workspace_layouts (user_id, match_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_workspace_layouts TO authenticated;
GRANT ALL ON public.match_workspace_layouts TO service_role;

ALTER TABLE public.match_workspace_layouts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own workspace layouts"
  ON public.match_workspace_layouts
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE TRIGGER update_match_workspace_layouts_updated_at
  BEFORE UPDATE ON public.match_workspace_layouts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();