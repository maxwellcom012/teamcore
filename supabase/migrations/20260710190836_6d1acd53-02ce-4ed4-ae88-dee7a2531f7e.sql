
CREATE TYPE public.srpe_session_type AS ENUM ('training', 'match');

CREATE TABLE public.srpe_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE RESTRICT,
  season_id UUID REFERENCES public.seasons(id),
  attendance_session_id UUID REFERENCES public.attendance_sessions(id),
  session_date DATE NOT NULL,
  session_type public.srpe_session_type NOT NULL,
  duration_minutes INT NOT NULL,
  rpe SMALLINT NOT NULL,
  session_load NUMERIC(10,2) GENERATED ALWAYS AS (duration_minutes::numeric * rpe::numeric) STORED,
  notes TEXT,
  device_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT srpe_rpe_chk CHECK (rpe BETWEEN 0 AND 10),
  CONSTRAINT srpe_duration_chk CHECK (duration_minutes > 0 AND duration_minutes <= 600),
  UNIQUE (player_id, session_date, session_type, attendance_session_id)
);

GRANT SELECT, INSERT, UPDATE ON public.srpe_submissions TO authenticated;
GRANT ALL ON public.srpe_submissions TO service_role;

ALTER TABLE public.srpe_submissions ENABLE ROW LEVEL SECURITY;

CREATE INDEX srpe_player_date_idx ON public.srpe_submissions(player_id, session_date DESC);
CREATE INDEX srpe_date_idx ON public.srpe_submissions(session_date);
CREATE INDEX srpe_season_idx ON public.srpe_submissions(season_id);
CREATE INDEX srpe_session_type_idx ON public.srpe_submissions(session_type);
CREATE INDEX srpe_attendance_idx ON public.srpe_submissions(attendance_session_id) WHERE attendance_session_id IS NOT NULL;

CREATE TRIGGER update_srpe_submissions_updated_at
  BEFORE UPDATE ON public.srpe_submissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "View sRPE - own or staff"
  ON public.srpe_submissions FOR SELECT TO authenticated
  USING (
    public.has_permission(auth.uid(), 'srpe.view')
    OR EXISTS (SELECT 1 FROM public.players p WHERE p.id = player_id AND p.profile_id = auth.uid())
  );

CREATE POLICY "Insert sRPE - own or manager"
  ON public.srpe_submissions FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission(auth.uid(), 'srpe.manage')
    OR EXISTS (SELECT 1 FROM public.players p WHERE p.id = player_id AND p.profile_id = auth.uid())
  );

CREATE POLICY "Update sRPE - managers only"
  ON public.srpe_submissions FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'srpe.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'srpe.manage'));

INSERT INTO public.permissions (key, module, name, description) VALUES
  ('srpe.view',   'srpe', 'View sRPE',   'View sRPE submissions'),
  ('srpe.manage', 'srpe', 'Manage sRPE', 'Edit sRPE submissions and configuration'),
  ('srpe.export', 'srpe', 'Export sRPE', 'Export sRPE data')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE
  (p.key = 'srpe.view'   AND r.key IN ('admin','coach','medical','physio','analyst','manager'))
  OR (p.key = 'srpe.manage' AND r.key IN ('admin','coach','manager'))
  OR (p.key = 'srpe.export' AND r.key IN ('admin','coach','medical','physio','analyst','manager'))
ON CONFLICT DO NOTHING;
