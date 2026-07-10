
CREATE TYPE public.attendance_session_type AS ENUM ('training', 'match');
CREATE TYPE public.attendance_status AS ENUM ('present', 'absent', 'late', 'excused', 'injured');

CREATE TABLE public.attendance_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL REFERENCES public.seasons(id) ON DELETE RESTRICT,
  session_date DATE NOT NULL,
  session_type public.attendance_session_type NOT NULL,
  title TEXT NOT NULL,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance_sessions TO authenticated;
GRANT ALL ON public.attendance_sessions TO service_role;

ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;

CREATE INDEX attendance_sessions_season_idx ON public.attendance_sessions(season_id);
CREATE INDEX attendance_sessions_date_idx ON public.attendance_sessions(session_date);
CREATE INDEX attendance_sessions_type_idx ON public.attendance_sessions(session_type);
CREATE INDEX attendance_sessions_deleted_idx ON public.attendance_sessions(deleted_at);

CREATE TRIGGER update_attendance_sessions_updated_at
  BEFORE UPDATE ON public.attendance_sessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Authenticated can view non-deleted sessions"
  ON public.attendance_sessions FOR SELECT TO authenticated
  USING (deleted_at IS NULL OR public.has_permission(auth.uid(), 'attendance.manage'));

CREATE POLICY "Managers can insert sessions"
  ON public.attendance_sessions FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'attendance.manage'));

CREATE POLICY "Managers can update sessions"
  ON public.attendance_sessions FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'attendance.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'attendance.manage'));

CREATE POLICY "No hard delete of sessions"
  ON public.attendance_sessions FOR DELETE TO authenticated
  USING (false);

CREATE TABLE public.attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.attendance_sessions(id) ON DELETE RESTRICT,
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE RESTRICT,
  status public.attendance_status NOT NULL,
  injury_id UUID REFERENCES public.injuries(id),
  injury_notes TEXT,
  notes TEXT,
  marked_by UUID REFERENCES auth.users(id),
  marked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, player_id),
  CONSTRAINT attendance_injury_ref_only_when_injured
    CHECK (injury_id IS NULL OR status = 'injured')
);

GRANT SELECT, INSERT, UPDATE ON public.attendance_records TO authenticated;
GRANT ALL ON public.attendance_records TO service_role;

ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

CREATE INDEX attendance_records_session_idx ON public.attendance_records(session_id);
CREATE INDEX attendance_records_player_idx ON public.attendance_records(player_id);
CREATE INDEX attendance_records_status_idx ON public.attendance_records(status);
CREATE INDEX attendance_records_player_status_idx ON public.attendance_records(player_id, status);
CREATE INDEX attendance_records_injury_idx ON public.attendance_records(injury_id) WHERE injury_id IS NOT NULL;

CREATE TRIGGER update_attendance_records_updated_at
  BEFORE UPDATE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Authenticated can view attendance records"
  ON public.attendance_records FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Managers can insert attendance records"
  ON public.attendance_records FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'attendance.manage'));

CREATE POLICY "Managers can update attendance records"
  ON public.attendance_records FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'attendance.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'attendance.manage'));

INSERT INTO public.permissions (key, module, name, description) VALUES
  ('attendance.view',   'attendance', 'View attendance',   'View attendance sessions and records'),
  ('attendance.manage', 'attendance', 'Manage attendance', 'Create and edit attendance sessions and records'),
  ('attendance.export', 'attendance', 'Export attendance', 'Export attendance data')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE
  (p.key = 'attendance.view'   AND r.key IN ('admin','coach','medical','physio','analyst','manager'))
  OR (p.key = 'attendance.manage' AND r.key IN ('admin','coach','manager'))
  OR (p.key = 'attendance.export' AND r.key IN ('admin','coach','manager','analyst'))
ON CONFLICT DO NOTHING;
