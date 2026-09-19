-- Video Telestration Studio: drawings saved against a tagged moment, plus
-- ordered tactical meeting decks. Drawings are annotations only — they never
-- create events or change any tagged data.

CREATE TABLE public.match_annotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.match_events(id) ON DELETE SET NULL,
  period public.match_period NOT NULL DEFAULT 'first_half',
  video_time_ms bigint NOT NULL DEFAULT 0,
  shapes jsonb NOT NULL DEFAULT '[]'::jsonb,
  note text,
  freeze_ms integer NOT NULL DEFAULT 3000,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX match_annotations_match_idx ON public.match_annotations (match_id) WHERE deleted_at IS NULL;
CREATE INDEX match_annotations_event_idx ON public.match_annotations (event_id) WHERE deleted_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_annotations TO authenticated;
GRANT ALL ON public.match_annotations TO service_role;
ALTER TABLE public.match_annotations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff read annotations" ON public.match_annotations
  FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND NOT public.is_player(auth.uid()));

CREATE POLICY "Authors manage their annotations" ON public.match_annotations
  FOR ALL TO authenticated
  USING (created_by = auth.uid() AND NOT public.is_player(auth.uid()))
  WITH CHECK (created_by = auth.uid() AND NOT public.is_player(auth.uid()));

CREATE TRIGGER match_annotations_touch BEFORE UPDATE ON public.match_annotations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.tactical_decks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  is_shared boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tactical_decks TO authenticated;
GRANT ALL ON public.tactical_decks TO service_role;
ALTER TABLE public.tactical_decks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff read decks" ON public.tactical_decks
  FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND NOT public.is_player(auth.uid()) AND (is_shared OR created_by = auth.uid()));

CREATE POLICY "Owners manage their decks" ON public.tactical_decks
  FOR ALL TO authenticated
  USING (created_by = auth.uid() AND NOT public.is_player(auth.uid()))
  WITH CHECK (created_by = auth.uid() AND NOT public.is_player(auth.uid()));

CREATE TRIGGER tactical_decks_touch BEFORE UPDATE ON public.tactical_decks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.tactical_deck_slides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id uuid NOT NULL REFERENCES public.tactical_decks(id) ON DELETE CASCADE,
  order_index integer NOT NULL DEFAULT 0,
  match_id uuid REFERENCES public.matches(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.match_events(id) ON DELETE SET NULL,
  annotation_id uuid REFERENCES public.match_annotations(id) ON DELETE SET NULL,
  title text,
  note text,
  freeze_ms integer NOT NULL DEFAULT 3000,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX tactical_deck_slides_deck_idx ON public.tactical_deck_slides (deck_id, order_index);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tactical_deck_slides TO authenticated;
GRANT ALL ON public.tactical_deck_slides TO service_role;
ALTER TABLE public.tactical_deck_slides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff read deck slides" ON public.tactical_deck_slides
  FOR SELECT TO authenticated
  USING (
    NOT public.is_player(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.tactical_decks d
      WHERE d.id = deck_id AND d.deleted_at IS NULL AND (d.is_shared OR d.created_by = auth.uid())
    )
  );

CREATE POLICY "Deck owners manage slides" ON public.tactical_deck_slides
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.tactical_decks d WHERE d.id = deck_id AND d.created_by = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.tactical_decks d WHERE d.id = deck_id AND d.created_by = auth.uid())
  );

CREATE TRIGGER tactical_deck_slides_touch BEFORE UPDATE ON public.tactical_deck_slides
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Optional module + permissions
INSERT INTO public.module_settings (module_key, display_name, description, icon, is_active, sort_order)
VALUES ('telestration', 'Telestration & Meetings', 'Draw on match video and build tactical meeting decks.', 'PenTool', true, 60)
ON CONFLICT (module_key) DO NOTHING;

INSERT INTO public.permissions (key, module, name, description) VALUES
  ('telestration.view', 'telestration', 'View telestration', 'Open drawings on clips and present tactical meeting decks'),
  ('telestration.manage', 'telestration', 'Create telestration', 'Draw on clips, save annotations and build meeting decks')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE p.key IN ('telestration.view', 'telestration.manage')
  AND r.key IN ('admin', 'analyst', 'coach')
ON CONFLICT DO NOTHING;