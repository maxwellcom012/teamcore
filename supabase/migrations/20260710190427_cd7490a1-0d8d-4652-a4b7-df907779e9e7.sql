
-- Questions (configurable)
CREATE TABLE public.wellness_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  description TEXT,
  scale_min SMALLINT NOT NULL DEFAULT 1,
  scale_max SMALLINT NOT NULL DEFAULT 5,
  weight NUMERIC(6,3) NOT NULL DEFAULT 1.0,
  invert BOOLEAN NOT NULL DEFAULT false, -- if higher raw score = worse readiness
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT wellness_questions_scale_chk CHECK (scale_max > scale_min)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.wellness_questions TO authenticated;
GRANT ALL ON public.wellness_questions TO service_role;

ALTER TABLE public.wellness_questions ENABLE ROW LEVEL SECURITY;

CREATE INDEX wellness_questions_active_idx ON public.wellness_questions(is_active, sort_order);

CREATE TRIGGER update_wellness_questions_updated_at
  BEFORE UPDATE ON public.wellness_questions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Auth can view questions"
  ON public.wellness_questions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Managers manage questions - insert"
  ON public.wellness_questions FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'wellness.manage'));
CREATE POLICY "Managers manage questions - update"
  ON public.wellness_questions FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'wellness.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'wellness.manage'));
CREATE POLICY "No delete of questions"
  ON public.wellness_questions FOR DELETE TO authenticated USING (false);

-- Submissions (one per player per day)
CREATE TABLE public.wellness_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE RESTRICT,
  season_id UUID REFERENCES public.seasons(id),
  submission_date DATE NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  score NUMERIC(6,3),
  score_version TEXT,
  notes TEXT,
  device_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (player_id, submission_date)
);

GRANT SELECT, INSERT, UPDATE ON public.wellness_submissions TO authenticated;
GRANT ALL ON public.wellness_submissions TO service_role;

ALTER TABLE public.wellness_submissions ENABLE ROW LEVEL SECURITY;

CREATE INDEX wellness_submissions_player_date_idx ON public.wellness_submissions(player_id, submission_date DESC);
CREATE INDEX wellness_submissions_date_idx ON public.wellness_submissions(submission_date);
CREATE INDEX wellness_submissions_season_idx ON public.wellness_submissions(season_id);

CREATE TRIGGER update_wellness_submissions_updated_at
  BEFORE UPDATE ON public.wellness_submissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Players see own; staff with wellness.view see all
CREATE POLICY "View submissions - own or staff"
  ON public.wellness_submissions FOR SELECT TO authenticated
  USING (
    public.has_permission(auth.uid(), 'wellness.view')
    OR EXISTS (SELECT 1 FROM public.players p WHERE p.id = player_id AND p.profile_id = auth.uid())
  );

-- Players insert their own; managers can insert on behalf
CREATE POLICY "Insert submissions - own or manager"
  ON public.wellness_submissions FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission(auth.uid(), 'wellness.manage')
    OR EXISTS (SELECT 1 FROM public.players p WHERE p.id = player_id AND p.profile_id = auth.uid())
  );

-- Only managers can edit after submission
CREATE POLICY "Update submissions - managers only"
  ON public.wellness_submissions FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'wellness.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'wellness.manage'));

-- Answers
CREATE TABLE public.wellness_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.wellness_submissions(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.wellness_questions(id) ON DELETE RESTRICT,
  question_key TEXT NOT NULL,
  value NUMERIC(6,2) NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (submission_id, question_id)
);

GRANT SELECT, INSERT, UPDATE ON public.wellness_answers TO authenticated;
GRANT ALL ON public.wellness_answers TO service_role;

ALTER TABLE public.wellness_answers ENABLE ROW LEVEL SECURITY;

CREATE INDEX wellness_answers_submission_idx ON public.wellness_answers(submission_id);
CREATE INDEX wellness_answers_question_idx ON public.wellness_answers(question_id);

CREATE TRIGGER update_wellness_answers_updated_at
  BEFORE UPDATE ON public.wellness_answers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "View answers - own or staff"
  ON public.wellness_answers FOR SELECT TO authenticated
  USING (
    public.has_permission(auth.uid(), 'wellness.view')
    OR EXISTS (
      SELECT 1 FROM public.wellness_submissions s
      JOIN public.players p ON p.id = s.player_id
      WHERE s.id = submission_id AND p.profile_id = auth.uid()
    )
  );

CREATE POLICY "Insert answers - own or manager"
  ON public.wellness_answers FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission(auth.uid(), 'wellness.manage')
    OR EXISTS (
      SELECT 1 FROM public.wellness_submissions s
      JOIN public.players p ON p.id = s.player_id
      WHERE s.id = submission_id AND p.profile_id = auth.uid()
    )
  );

CREATE POLICY "Update answers - managers only"
  ON public.wellness_answers FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'wellness.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'wellness.manage'));

-- Permissions
INSERT INTO public.permissions (key, module, name, description) VALUES
  ('wellness.view',   'wellness', 'View wellness',   'View wellness questions, submissions and answers'),
  ('wellness.manage', 'wellness', 'Manage wellness', 'Configure questions and edit submissions'),
  ('wellness.export', 'wellness', 'Export wellness', 'Export wellness data')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE
  (p.key = 'wellness.view'   AND r.key IN ('admin','coach','medical','physio','analyst','manager'))
  OR (p.key = 'wellness.manage' AND r.key IN ('admin','medical','physio','manager'))
  OR (p.key = 'wellness.export' AND r.key IN ('admin','coach','medical','physio','analyst','manager'))
ON CONFLICT DO NOTHING;

-- Seed default 1-5 questions
INSERT INTO public.wellness_questions (key, label, description, scale_min, scale_max, weight, invert, sort_order) VALUES
  ('sleep_quality',   'Sleep quality',   'How well did you sleep last night?', 1, 5, 1.0, false, 10),
  ('fatigue',         'Fatigue',         'How fatigued do you feel?',          1, 5, 1.0, true,  20),
  ('muscle_soreness', 'Muscle soreness', 'How sore do your muscles feel?',     1, 5, 1.0, true,  30),
  ('stress',          'Stress',          'How stressed do you feel?',          1, 5, 1.0, true,  40),
  ('mood',            'Mood',            'How is your mood today?',            1, 5, 1.0, false, 50)
ON CONFLICT (key) DO NOTHING;

-- Default scoring config in site_settings (data-driven)
INSERT INTO public.site_settings (category, key, value, description)
VALUES (
  'system',
  'wellness_scoring',
  jsonb_build_object(
    'version', 'v1',
    'formula', 'weighted_mean',
    'normalize_to', 100,
    'thresholds', jsonb_build_object('green', 75, 'amber', 50)
  ),
  'Wellness score computation configuration'
)
ON CONFLICT (category, key) DO NOTHING;
