
CREATE TYPE public.corrective_program_level AS ENUM ('beginner', 'intermediate', 'advanced');
CREATE TYPE public.corrective_assignment_status AS ENUM ('pending', 'in_progress', 'completed', 'cancelled');
CREATE TYPE public.corrective_progress_status AS ENUM ('pending', 'in_progress', 'completed');

-- Exercise library
CREATE TABLE public.corrective_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  body_area TEXT,
  video_url TEXT,
  media JSONB NOT NULL DEFAULT '[]'::jsonb,
  default_sets INT,
  default_reps INT,
  default_duration_seconds INT,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.corrective_exercises TO authenticated;
GRANT ALL ON public.corrective_exercises TO service_role;
ALTER TABLE public.corrective_exercises ENABLE ROW LEVEL SECURITY;
CREATE INDEX corrective_exercises_active_idx ON public.corrective_exercises(is_active);
CREATE INDEX corrective_exercises_category_idx ON public.corrective_exercises(category);
CREATE INDEX corrective_exercises_body_area_idx ON public.corrective_exercises(body_area);
CREATE INDEX corrective_exercises_deleted_idx ON public.corrective_exercises(deleted_at);
CREATE TRIGGER update_corrective_exercises_updated_at
  BEFORE UPDATE ON public.corrective_exercises
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Auth view exercises" ON public.corrective_exercises FOR SELECT TO authenticated
  USING (deleted_at IS NULL OR public.has_permission(auth.uid(), 'corrective.manage'));
CREATE POLICY "Manage insert exercises" ON public.corrective_exercises FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'corrective.manage'));
CREATE POLICY "Manage update exercises" ON public.corrective_exercises FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'corrective.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'corrective.manage'));
CREATE POLICY "No hard delete exercises" ON public.corrective_exercises FOR DELETE TO authenticated USING (false);

-- Program templates
CREATE TABLE public.corrective_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  level public.corrective_program_level NOT NULL DEFAULT 'beginner',
  total_weeks INT NOT NULL DEFAULT 1,
  is_template BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT corrective_programs_weeks_chk CHECK (total_weeks > 0)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.corrective_programs TO authenticated;
GRANT ALL ON public.corrective_programs TO service_role;
ALTER TABLE public.corrective_programs ENABLE ROW LEVEL SECURITY;
CREATE INDEX corrective_programs_active_idx ON public.corrective_programs(is_active);
CREATE INDEX corrective_programs_level_idx ON public.corrective_programs(level);
CREATE INDEX corrective_programs_deleted_idx ON public.corrective_programs(deleted_at);
CREATE TRIGGER update_corrective_programs_updated_at
  BEFORE UPDATE ON public.corrective_programs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Auth view programs" ON public.corrective_programs FOR SELECT TO authenticated
  USING (deleted_at IS NULL OR public.has_permission(auth.uid(), 'corrective.manage'));
CREATE POLICY "Manage insert programs" ON public.corrective_programs FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'corrective.manage'));
CREATE POLICY "Manage update programs" ON public.corrective_programs FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'corrective.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'corrective.manage'));
CREATE POLICY "No hard delete programs" ON public.corrective_programs FOR DELETE TO authenticated USING (false);

-- Program items (exercises inside a program template)
CREATE TABLE public.corrective_program_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.corrective_programs(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES public.corrective_exercises(id) ON DELETE RESTRICT,
  week INT NOT NULL DEFAULT 1,
  day INT NOT NULL DEFAULT 1,
  sets INT,
  reps INT,
  duration_seconds INT,
  sort_order INT NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT corrective_pe_week_chk CHECK (week >= 1),
  CONSTRAINT corrective_pe_day_chk CHECK (day BETWEEN 1 AND 7)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.corrective_program_exercises TO authenticated;
GRANT ALL ON public.corrective_program_exercises TO service_role;
ALTER TABLE public.corrective_program_exercises ENABLE ROW LEVEL SECURITY;
CREATE INDEX corrective_pe_program_idx ON public.corrective_program_exercises(program_id, week, day, sort_order);
CREATE INDEX corrective_pe_exercise_idx ON public.corrective_program_exercises(exercise_id);
CREATE TRIGGER update_corrective_pe_updated_at
  BEFORE UPDATE ON public.corrective_program_exercises
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Auth view program exercises" ON public.corrective_program_exercises FOR SELECT TO authenticated USING (true);
CREATE POLICY "Manage insert pe" ON public.corrective_program_exercises FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'corrective.manage'));
CREATE POLICY "Manage update pe" ON public.corrective_program_exercises FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'corrective.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'corrective.manage'));
CREATE POLICY "Manage delete pe" ON public.corrective_program_exercises FOR DELETE TO authenticated
  USING (public.has_permission(auth.uid(), 'corrective.manage'));

-- Assignments (program → player)
CREATE TABLE public.corrective_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.corrective_programs(id) ON DELETE RESTRICT,
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE RESTRICT,
  season_id UUID REFERENCES public.seasons(id),
  injury_id UUID REFERENCES public.injuries(id),
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  status public.corrective_assignment_status NOT NULL DEFAULT 'pending',
  completion_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  notes TEXT,
  assigned_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT corrective_assign_end_chk CHECK (end_date IS NULL OR end_date >= start_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.corrective_assignments TO authenticated;
GRANT ALL ON public.corrective_assignments TO service_role;
ALTER TABLE public.corrective_assignments ENABLE ROW LEVEL SECURITY;
CREATE INDEX corrective_assign_player_idx ON public.corrective_assignments(player_id);
CREATE INDEX corrective_assign_program_idx ON public.corrective_assignments(program_id);
CREATE INDEX corrective_assign_status_idx ON public.corrective_assignments(status);
CREATE INDEX corrective_assign_start_idx ON public.corrective_assignments(start_date);
CREATE INDEX corrective_assign_injury_idx ON public.corrective_assignments(injury_id) WHERE injury_id IS NOT NULL;
CREATE INDEX corrective_assign_deleted_idx ON public.corrective_assignments(deleted_at);
CREATE TRIGGER update_corrective_assign_updated_at
  BEFORE UPDATE ON public.corrective_assignments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "View assignments - own or staff"
  ON public.corrective_assignments FOR SELECT TO authenticated
  USING (
    public.has_permission(auth.uid(), 'corrective.view')
    OR EXISTS (SELECT 1 FROM public.players p WHERE p.id = player_id AND p.profile_id = auth.uid())
  );
CREATE POLICY "Insert assignments - manager" ON public.corrective_assignments FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'corrective.manage'));
CREATE POLICY "Update assignments - manager" ON public.corrective_assignments FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'corrective.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'corrective.manage'));
CREATE POLICY "No hard delete assignments" ON public.corrective_assignments FOR DELETE TO authenticated USING (false);

-- Per-exercise progress
CREATE TABLE public.corrective_assignment_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.corrective_assignments(id) ON DELETE CASCADE,
  program_exercise_id UUID NOT NULL REFERENCES public.corrective_program_exercises(id) ON DELETE RESTRICT,
  status public.corrective_progress_status NOT NULL DEFAULT 'pending',
  completed_at TIMESTAMPTZ,
  notes TEXT,
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (assignment_id, program_exercise_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.corrective_assignment_progress TO authenticated;
GRANT ALL ON public.corrective_assignment_progress TO service_role;
ALTER TABLE public.corrective_assignment_progress ENABLE ROW LEVEL SECURITY;
CREATE INDEX corrective_progress_assign_idx ON public.corrective_assignment_progress(assignment_id);
CREATE INDEX corrective_progress_status_idx ON public.corrective_assignment_progress(status);
CREATE TRIGGER update_corrective_progress_updated_at
  BEFORE UPDATE ON public.corrective_assignment_progress
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "View progress - own or staff"
  ON public.corrective_assignment_progress FOR SELECT TO authenticated
  USING (
    public.has_permission(auth.uid(), 'corrective.view')
    OR EXISTS (
      SELECT 1 FROM public.corrective_assignments a
      JOIN public.players p ON p.id = a.player_id
      WHERE a.id = assignment_id AND p.profile_id = auth.uid()
    )
  );
CREATE POLICY "Insert progress - own or manager"
  ON public.corrective_assignment_progress FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission(auth.uid(), 'corrective.manage')
    OR EXISTS (
      SELECT 1 FROM public.corrective_assignments a
      JOIN public.players p ON p.id = a.player_id
      WHERE a.id = assignment_id AND p.profile_id = auth.uid()
    )
  );
CREATE POLICY "Update progress - own or manager"
  ON public.corrective_assignment_progress FOR UPDATE TO authenticated
  USING (
    public.has_permission(auth.uid(), 'corrective.manage')
    OR EXISTS (
      SELECT 1 FROM public.corrective_assignments a
      JOIN public.players p ON p.id = a.player_id
      WHERE a.id = assignment_id AND p.profile_id = auth.uid()
    )
  )
  WITH CHECK (
    public.has_permission(auth.uid(), 'corrective.manage')
    OR EXISTS (
      SELECT 1 FROM public.corrective_assignments a
      JOIN public.players p ON p.id = a.player_id
      WHERE a.id = assignment_id AND p.profile_id = auth.uid()
    )
  );
CREATE POLICY "No hard delete progress" ON public.corrective_assignment_progress FOR DELETE TO authenticated USING (false);

-- Auto-completion trigger: recomputes assignment.completion_pct and status
CREATE OR REPLACE FUNCTION public.recompute_corrective_assignment_progress()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  aid UUID;
  total INT;
  done INT;
  in_prog INT;
  pct NUMERIC(5,2);
  new_status public.corrective_assignment_status;
BEGIN
  aid := COALESCE(NEW.assignment_id, OLD.assignment_id);

  SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'completed'), COUNT(*) FILTER (WHERE status = 'in_progress')
    INTO total, done, in_prog
  FROM public.corrective_assignment_progress
  WHERE assignment_id = aid;

  IF total = 0 THEN pct := 0; ELSE pct := ROUND((done::numeric / total::numeric) * 100, 2); END IF;

  IF total > 0 AND done = total THEN new_status := 'completed';
  ELSIF done > 0 OR in_prog > 0 THEN new_status := 'in_progress';
  ELSE new_status := 'pending';
  END IF;

  UPDATE public.corrective_assignments
     SET completion_pct = pct,
         status = CASE WHEN status = 'cancelled' THEN status ELSE new_status END,
         updated_at = now()
   WHERE id = aid;

  RETURN NULL;
END;
$$;

CREATE TRIGGER corrective_progress_recompute_ins
  AFTER INSERT ON public.corrective_assignment_progress
  FOR EACH ROW EXECUTE FUNCTION public.recompute_corrective_assignment_progress();
CREATE TRIGGER corrective_progress_recompute_upd
  AFTER UPDATE ON public.corrective_assignment_progress
  FOR EACH ROW EXECUTE FUNCTION public.recompute_corrective_assignment_progress();

-- Permissions
INSERT INTO public.permissions (key, module, name, description) VALUES
  ('corrective.view',   'corrective', 'View corrective',   'View corrective programs, assignments and progress'),
  ('corrective.manage', 'corrective', 'Manage corrective', 'Create and edit programs, exercises and assignments'),
  ('corrective.export', 'corrective', 'Export corrective', 'Export corrective program data')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE
  (p.key = 'corrective.view'   AND r.key IN ('admin','coach','medical','physio','analyst','manager'))
  OR (p.key = 'corrective.manage' AND r.key IN ('admin','medical','physio','manager'))
  OR (p.key = 'corrective.export' AND r.key IN ('admin','coach','medical','physio','analyst','manager'))
ON CONFLICT DO NOTHING;
