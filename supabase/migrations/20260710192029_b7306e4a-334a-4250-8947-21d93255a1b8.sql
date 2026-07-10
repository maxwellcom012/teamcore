
CREATE TYPE public.audit_action AS ENUM ('create', 'update', 'delete', 'restore');

CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID,
  action public.audit_action NOT NULL,
  actor_id UUID,
  actor_email TEXT,
  before_data JSONB,
  after_data JSONB,
  diff JSONB,
  client_id TEXT,
  device_id TEXT,
  request_id TEXT,
  ip_address INET,
  user_agent TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE INDEX audit_logs_entity_idx ON public.audit_logs(entity_type, entity_id);
CREATE INDEX audit_logs_actor_idx ON public.audit_logs(actor_id);
CREATE INDEX audit_logs_action_idx ON public.audit_logs(action);
CREATE INDEX audit_logs_created_idx ON public.audit_logs(created_at DESC);
CREATE INDEX audit_logs_entity_time_idx ON public.audit_logs(entity_type, created_at DESC);

CREATE POLICY "View audit - staff only"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.has_permission(auth.uid(), 'audit.view'));

-- Allow triggers to insert; anon/authenticated inserts go through the trigger's SECURITY DEFINER function
CREATE POLICY "Insert audit - authenticated"
  ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (true);

CREATE POLICY "No update audit" ON public.audit_logs FOR UPDATE TO authenticated USING (false);
CREATE POLICY "No delete audit" ON public.audit_logs FOR DELETE TO authenticated USING (false);

-- Generic audit trigger function
CREATE OR REPLACE FUNCTION public.log_audit_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_action public.audit_action;
  v_entity_id UUID;
  v_before JSONB;
  v_after  JSONB;
  v_diff   JSONB;
  v_key    TEXT;
  v_old_val JSONB;
  v_new_val JSONB;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'create';
    v_before := NULL;
    v_after  := to_jsonb(NEW);
    v_entity_id := (v_after->>'id')::UUID;
  ELSIF TG_OP = 'UPDATE' THEN
    v_before := to_jsonb(OLD);
    v_after  := to_jsonb(NEW);
    v_entity_id := (v_after->>'id')::UUID;

    -- Soft-delete detection
    IF (v_before ? 'deleted_at')
       AND (v_before->>'deleted_at') IS NULL
       AND (v_after->>'deleted_at')  IS NOT NULL THEN
      v_action := 'delete';
    ELSIF (v_before ? 'deleted_at')
       AND (v_before->>'deleted_at') IS NOT NULL
       AND (v_after->>'deleted_at')  IS NULL THEN
      v_action := 'restore';
    ELSE
      v_action := 'update';
    END IF;

    -- Build a small diff of changed keys
    v_diff := '{}'::jsonb;
    FOR v_key IN SELECT jsonb_object_keys(v_after) LOOP
      v_old_val := v_before -> v_key;
      v_new_val := v_after  -> v_key;
      IF v_old_val IS DISTINCT FROM v_new_val THEN
        v_diff := v_diff || jsonb_build_object(v_key, jsonb_build_object('before', v_old_val, 'after', v_new_val));
      END IF;
    END LOOP;

    -- Skip pure updated_at churn
    IF v_diff = '{}'::jsonb OR (jsonb_object_keys(v_diff) = 'updated_at' AND (SELECT count(*) FROM jsonb_object_keys(v_diff)) = 1) THEN
      RETURN NULL;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    v_action := 'delete';
    v_before := to_jsonb(OLD);
    v_after  := NULL;
    v_entity_id := (v_before->>'id')::UUID;
  END IF;

  INSERT INTO public.audit_logs (
    entity_type, entity_id, action, actor_id, before_data, after_data, diff
  ) VALUES (
    TG_TABLE_NAME, v_entity_id, v_action, auth.uid(), v_before, v_after, v_diff
  );

  RETURN NULL;
END;
$$;

-- Attach audit triggers to covered tables
DO $do$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'players','injuries',
    'attendance_sessions','attendance_records',
    'wellness_questions','wellness_submissions','wellness_answers',
    'srpe_submissions',
    'corrective_exercises','corrective_programs','corrective_program_exercises',
    'corrective_assignments','corrective_assignment_progress',
    'notifications','notification_templates','notification_schedules','announcements',
    'site_settings','module_settings',
    'permissions','roles','role_permissions','user_roles'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS audit_%I ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER audit_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();',
      t, t
    );
  END LOOP;
END
$do$;

-- Permissions
INSERT INTO public.permissions (key, module, name, description) VALUES
  ('audit.view',   'audit', 'View audit logs',   'View system audit logs'),
  ('audit.export', 'audit', 'Export audit logs', 'Export audit logs')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r CROSS JOIN public.permissions p
WHERE
  (p.key = 'audit.view'   AND r.key IN ('admin','manager'))
  OR (p.key = 'audit.export' AND r.key IN ('admin'))
ON CONFLICT DO NOTHING;
