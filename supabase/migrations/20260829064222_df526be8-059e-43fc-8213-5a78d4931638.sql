ALTER TABLE public.match_event_types
  ADD COLUMN IF NOT EXISTS icon_key text,
  ADD COLUMN IF NOT EXISTS needs_notes boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS outcome_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS supports_sequence boolean NOT NULL DEFAULT false;

-- Events that already have result options keep requiring a result, so existing
-- tagging behaviour is unchanged.
UPDATE public.match_event_types t
   SET outcome_required = true
 WHERE EXISTS (
   SELECT 1 FROM public.match_event_outcome_options o
    WHERE o.event_type_key = t.key AND o.is_enabled = true
      AND o.value <> 'neutral'
 );

CREATE TABLE IF NOT EXISTS public.match_analysis_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  workspace jsonb NOT NULL DEFAULT '{}'::jsonb,
  visualization jsonb NOT NULL DEFAULT '{}'::jsonb,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.match_analysis_settings TO authenticated;
GRANT ALL ON public.match_analysis_settings TO service_role;

ALTER TABLE public.match_analysis_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can read match analysis settings"
  ON public.match_analysis_settings FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Managers can create match analysis settings"
  ON public.match_analysis_settings FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission(auth.uid(), 'match_analysis.settings')
    OR public.has_permission(auth.uid(), 'settings.manage')
  );

CREATE POLICY "Managers can update match analysis settings"
  ON public.match_analysis_settings FOR UPDATE TO authenticated
  USING (
    public.has_permission(auth.uid(), 'match_analysis.settings')
    OR public.has_permission(auth.uid(), 'settings.manage')
  )
  WITH CHECK (
    public.has_permission(auth.uid(), 'match_analysis.settings')
    OR public.has_permission(auth.uid(), 'settings.manage')
  );

CREATE TRIGGER update_match_analysis_settings_updated_at
  BEFORE UPDATE ON public.match_analysis_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.match_analysis_settings (id) VALUES (true)
  ON CONFLICT (id) DO NOTHING;