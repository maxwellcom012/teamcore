
CREATE TYPE public.availability_state AS ENUM ('available', 'modified_training', 'unavailable', 'injured', 'suspended');
CREATE TYPE public.availability_source AS ENUM ('injury', 'wellness', 'coach', 'manual', 'system');

CREATE TABLE public.player_availability (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  state public.availability_state NOT NULL,
  source public.availability_source NOT NULL,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  effective_to TIMESTAMPTZ,
  related_injury_id UUID REFERENCES public.injuries(id) ON DELETE SET NULL,
  related_wellness_submission_id UUID REFERENCES public.wellness_submissions(id) ON DELETE SET NULL,
  notes TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT player_availability_period_valid CHECK (effective_to IS NULL OR effective_to > effective_from)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.player_availability TO authenticated;
GRANT ALL ON public.player_availability TO service_role;

CREATE INDEX idx_player_availability_player ON public.player_availability(player_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_player_availability_state ON public.player_availability(state) WHERE deleted_at IS NULL;
CREATE INDEX idx_player_availability_source ON public.player_availability(source) WHERE deleted_at IS NULL;
CREATE INDEX idx_player_availability_effective ON public.player_availability(player_id, effective_from DESC);
CREATE INDEX idx_player_availability_injury ON public.player_availability(related_injury_id) WHERE related_injury_id IS NOT NULL;
CREATE INDEX idx_player_availability_wellness ON public.player_availability(related_wellness_submission_id) WHERE related_wellness_submission_id IS NOT NULL;
CREATE UNIQUE INDEX uniq_player_availability_open
  ON public.player_availability(player_id)
  WHERE effective_to IS NULL AND deleted_at IS NULL;

ALTER TABLE public.player_availability ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Players can view own availability"
  ON public.player_availability FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.players p WHERE p.id = player_availability.player_id AND p.profile_id = auth.uid()));

CREATE POLICY "Staff with availability.view can read all"
  ON public.player_availability FOR SELECT TO authenticated
  USING (public.has_permission(auth.uid(), 'availability.view'));

CREATE POLICY "Staff with availability.manage can insert"
  ON public.player_availability FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'availability.manage'));

CREATE POLICY "Staff with availability.manage can update"
  ON public.player_availability FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'availability.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'availability.manage'));

CREATE TRIGGER trg_player_availability_updated_at
  BEFORE UPDATE ON public.player_availability
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.player_availability_close_previous()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.effective_to IS NULL AND NEW.deleted_at IS NULL THEN
    UPDATE public.player_availability
       SET effective_to = NEW.effective_from, updated_at = now()
     WHERE player_id = NEW.player_id
       AND id <> NEW.id
       AND effective_to IS NULL
       AND deleted_at IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_player_availability_close_previous
  BEFORE INSERT ON public.player_availability
  FOR EACH ROW EXECUTE FUNCTION public.player_availability_close_previous();

CREATE TRIGGER trg_player_availability_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.player_availability
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

CREATE OR REPLACE FUNCTION public.get_current_availability(_player_id UUID)
RETURNS public.availability_state LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT state FROM public.player_availability
   WHERE player_id = _player_id AND deleted_at IS NULL AND effective_to IS NULL
   ORDER BY effective_from DESC LIMIT 1;
$$;

INSERT INTO public.permissions (key, name, description, module) VALUES
  ('availability.view', 'View Availability', 'View player availability records', 'players'),
  ('availability.manage', 'Manage Availability', 'Create and modify player availability records', 'players')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r CROSS JOIN public.permissions p
WHERE p.key = 'availability.view' AND r.key IN ('admin','manager','coach','medical','physio','analyst')
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r CROSS JOIN public.permissions p
WHERE p.key = 'availability.manage' AND r.key IN ('admin','manager','coach','medical','physio')
ON CONFLICT DO NOTHING;
