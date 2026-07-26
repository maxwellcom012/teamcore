
INSERT INTO public.module_settings (module_key, display_name, description, icon, is_active, sort_order)
VALUES ('time_breakdown', 'Time Breakdown', 'Per-half tactical action timeline imported from Excel for each match', 'clock', true, 95)
ON CONFLICT (module_key) DO NOTHING;

CREATE TABLE public.match_time_breakdown_actions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id           uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  half               smallint NOT NULL CHECK (half IN (1, 2)),
  category           text NOT NULL CHECK (category IN ('attacking', 'defending')),
  action_key         text NOT NULL,
  action_label       text NOT NULL,
  total_count        integer NOT NULL DEFAULT 0,
  good_count         integer NOT NULL DEFAULT 0,
  bad_count          integer NOT NULL DEFAULT 0,
  timestamps_seconds integer[] NOT NULL DEFAULT '{}',
  source_filename    text,
  uploaded_by        uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  uploaded_at        timestamptz NOT NULL DEFAULT now(),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (match_id, half, action_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_time_breakdown_actions TO authenticated;
GRANT ALL ON public.match_time_breakdown_actions TO service_role;

ALTER TABLE public.match_time_breakdown_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "time_breakdown_select" ON public.match_time_breakdown_actions
  FOR SELECT TO authenticated
  USING (
    public.is_module_active('time_breakdown')
    AND (public.has_permission(auth.uid(), 'match_analysis.view')
         OR public.has_permission(auth.uid(), 'match_analysis.manage'))
  );

CREATE POLICY "time_breakdown_insert" ON public.match_time_breakdown_actions
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_module_active('time_breakdown')
    AND public.has_permission(auth.uid(), 'match_analysis.manage')
  );

CREATE POLICY "time_breakdown_update" ON public.match_time_breakdown_actions
  FOR UPDATE TO authenticated
  USING (
    public.is_module_active('time_breakdown')
    AND public.has_permission(auth.uid(), 'match_analysis.manage')
  )
  WITH CHECK (
    public.is_module_active('time_breakdown')
    AND public.has_permission(auth.uid(), 'match_analysis.manage')
  );

CREATE POLICY "time_breakdown_delete" ON public.match_time_breakdown_actions
  FOR DELETE TO authenticated
  USING (
    public.is_module_active('time_breakdown')
    AND public.has_permission(auth.uid(), 'match_analysis.manage')
  );

CREATE TRIGGER trg_match_time_breakdown_updated_at
BEFORE UPDATE ON public.match_time_breakdown_actions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_match_time_breakdown_match_half
  ON public.match_time_breakdown_actions (match_id, half);
