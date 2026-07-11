
-- 1) Attach existing generic audit trigger to all 5 corrective tables.
DROP TRIGGER IF EXISTS audit_corrective_exercises ON public.corrective_exercises;
CREATE TRIGGER audit_corrective_exercises
  AFTER INSERT OR UPDATE OR DELETE ON public.corrective_exercises
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

DROP TRIGGER IF EXISTS audit_corrective_programs ON public.corrective_programs;
CREATE TRIGGER audit_corrective_programs
  AFTER INSERT OR UPDATE OR DELETE ON public.corrective_programs
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

DROP TRIGGER IF EXISTS audit_corrective_program_exercises ON public.corrective_program_exercises;
CREATE TRIGGER audit_corrective_program_exercises
  AFTER INSERT OR UPDATE OR DELETE ON public.corrective_program_exercises
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

DROP TRIGGER IF EXISTS audit_corrective_assignments ON public.corrective_assignments;
CREATE TRIGGER audit_corrective_assignments
  AFTER INSERT OR UPDATE OR DELETE ON public.corrective_assignments
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

DROP TRIGGER IF EXISTS audit_corrective_assignment_progress ON public.corrective_assignment_progress;
CREATE TRIGGER audit_corrective_assignment_progress
  AFTER INSERT OR UPDATE OR DELETE ON public.corrective_assignment_progress
  FOR EACH ROW EXECUTE FUNCTION public.log_audit_event();

-- 2) Seed the 4 notification templates used by the corrective module.
INSERT INTO public.notification_templates
  (type, key, name, description, title_template, message_template, default_channels, supported_variables, metadata, is_active, module_key)
VALUES
  ('corrective_assigned',   'corrective.assigned',   'Corrective program assigned', 'Sent when a corrective program is assigned to a player.', 'New corrective program: {{program_name}}', 'Hi {{player_first_name}}, you have a new corrective program "{{program_name}}" starting {{start_date}}.', ARRAY['inapp']::notification_channel[], ARRAY['player_first_name','program_name','start_date','end_date'], '{}'::jsonb, true, 'corrective'),
  ('corrective_reminder',   'corrective.due_soon',   'Corrective due soon',         'Sent 1 day before the program end date.',                 'Corrective program due tomorrow: {{program_name}}', 'Hi {{player_first_name}}, your corrective program "{{program_name}}" is due tomorrow ({{end_date}}).', ARRAY['inapp']::notification_channel[], ARRAY['player_first_name','program_name','end_date'], '{}'::jsonb, true, 'corrective'),
  ('corrective_escalation', 'corrective.overdue',    'Corrective overdue',          'Sent when a program end date is past and not completed.', 'Overdue corrective program: {{program_name}}',       'Hi {{player_first_name}}, your corrective program "{{program_name}}" was due on {{end_date}} and is still incomplete.', ARRAY['inapp']::notification_channel[], ARRAY['player_first_name','program_name','end_date'], '{}'::jsonb, true, 'corrective'),
  ('corrective_reminder',   'corrective.completed',  'Corrective completed',        'Sent when a player completes their corrective program.',  'Corrective program completed: {{program_name}}',     '{{player_full_name}} completed the corrective program "{{program_name}}" on {{completed_date}}.', ARRAY['inapp']::notification_channel[], ARRAY['player_full_name','program_name','completed_date'], '{}'::jsonb, true, 'corrective')
ON CONFLICT (key) DO NOTHING;
