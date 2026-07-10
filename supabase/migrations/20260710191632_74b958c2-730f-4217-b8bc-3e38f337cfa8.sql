
CREATE TYPE public.notification_type AS ENUM (
  'wellness_reminder', 'wellness_escalation',
  'srpe_reminder', 'srpe_escalation',
  'corrective_assigned', 'corrective_reminder', 'corrective_escalation',
  'club_announcement', 'custom'
);
CREATE TYPE public.notification_status AS ENUM (
  'pending', 'sent', 'delivered', 'opened', 'failed', 'cancelled'
);
CREATE TYPE public.notification_channel AS ENUM ('push', 'inapp', 'email', 'sms');
CREATE TYPE public.announcement_audience AS ENUM ('all', 'players', 'staff', 'role');

-- Templates
CREATE TABLE public.notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type public.notification_type NOT NULL,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  title_template TEXT NOT NULL,
  message_template TEXT NOT NULL,
  default_channels public.notification_channel[] NOT NULL DEFAULT ARRAY['push','inapp']::public.notification_channel[],
  supported_variables TEXT[] NOT NULL DEFAULT ARRAY[
    'player_name','player_first_name','club_name','program_name','program_level','program_week','today','current_time'
  ]::TEXT[],
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  module_key public.module_key,
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_templates TO authenticated;
GRANT ALL ON public.notification_templates TO service_role;
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
CREATE INDEX notif_templates_type_idx ON public.notification_templates(type);
CREATE INDEX notif_templates_active_idx ON public.notification_templates(is_active);
CREATE TRIGGER update_notif_templates_updated_at
  BEFORE UPDATE ON public.notification_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Auth view templates" ON public.notification_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "Manage insert templates" ON public.notification_templates FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'notifications.manage'));
CREATE POLICY "Manage update templates" ON public.notification_templates FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'notifications.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'notifications.manage'));
CREATE POLICY "No delete templates" ON public.notification_templates FOR DELETE TO authenticated USING (false);

-- Schedules
CREATE TABLE public.notification_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type public.notification_type NOT NULL,
  template_id UUID REFERENCES public.notification_templates(id),
  name TEXT NOT NULL,
  reminder_times TIME[] NOT NULL DEFAULT ARRAY[]::TIME[],
  days_of_week SMALLINT[] NOT NULL DEFAULT ARRAY[1,2,3,4,5,6,7]::SMALLINT[], -- 1=Mon..7=Sun
  timezone TEXT,
  escalation JSONB NOT NULL DEFAULT '{}'::jsonb, -- { after_minutes, escalate_to_roles, template_key }
  audience JSONB NOT NULL DEFAULT '{}'::jsonb,   -- { roles:[], players:[], all_players:true }
  module_key public.module_key,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_schedules TO authenticated;
GRANT ALL ON public.notification_schedules TO service_role;
ALTER TABLE public.notification_schedules ENABLE ROW LEVEL SECURITY;
CREATE INDEX notif_schedules_type_idx ON public.notification_schedules(type);
CREATE INDEX notif_schedules_active_idx ON public.notification_schedules(is_active);
CREATE TRIGGER update_notif_schedules_updated_at
  BEFORE UPDATE ON public.notification_schedules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Auth view schedules" ON public.notification_schedules FOR SELECT TO authenticated USING (true);
CREATE POLICY "Manage insert schedules" ON public.notification_schedules FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'notifications.manage'));
CREATE POLICY "Manage update schedules" ON public.notification_schedules FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'notifications.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'notifications.manage'));
CREATE POLICY "Manage delete schedules" ON public.notification_schedules FOR DELETE TO authenticated
  USING (public.has_permission(auth.uid(), 'notifications.manage'));

-- Notifications (individual)
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type public.notification_type NOT NULL,
  template_id UUID REFERENCES public.notification_templates(id),
  schedule_id UUID REFERENCES public.notification_schedules(id),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  variables JSONB NOT NULL DEFAULT '{}'::jsonb,
  channel public.notification_channel NOT NULL DEFAULT 'push',
  status public.notification_status NOT NULL DEFAULT 'pending',
  scheduled_for TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ,
  failed_reason TEXT,
  -- completion-awareness: cancel any pending row with this key when action done
  completion_key TEXT,
  -- polymorphic link back to source entity
  related_type TEXT,
  related_id UUID,
  module_key public.module_key,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE INDEX notifications_recipient_idx ON public.notifications(recipient_user_id, created_at DESC);
CREATE INDEX notifications_status_idx ON public.notifications(status);
CREATE INDEX notifications_type_idx ON public.notifications(type);
CREATE INDEX notifications_scheduled_for_idx ON public.notifications(scheduled_for) WHERE status = 'pending';
CREATE INDEX notifications_completion_idx ON public.notifications(completion_key) WHERE completion_key IS NOT NULL AND status = 'pending';
CREATE INDEX notifications_related_idx ON public.notifications(related_type, related_id);
CREATE TRIGGER update_notifications_updated_at
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "View notifications - own or staff"
  ON public.notifications FOR SELECT TO authenticated
  USING (recipient_user_id = auth.uid() OR public.has_permission(auth.uid(), 'notifications.view'));

CREATE POLICY "Insert notifications - manager"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'notifications.manage'));

-- Recipient can mark as opened; managers can update fully
CREATE POLICY "Update notifications - own opened or manager"
  ON public.notifications FOR UPDATE TO authenticated
  USING (recipient_user_id = auth.uid() OR public.has_permission(auth.uid(), 'notifications.manage'))
  WITH CHECK (recipient_user_id = auth.uid() OR public.has_permission(auth.uid(), 'notifications.manage'));

-- Announcements
CREATE TABLE public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  audience public.announcement_audience NOT NULL DEFAULT 'all',
  audience_roles TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  published_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
CREATE INDEX announcements_published_idx ON public.announcements(published_at DESC);
CREATE INDEX announcements_pinned_idx ON public.announcements(is_pinned) WHERE is_pinned = true;
CREATE INDEX announcements_deleted_idx ON public.announcements(deleted_at);
CREATE TRIGGER update_announcements_updated_at
  BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "View announcements"
  ON public.announcements FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL
    AND (published_at IS NULL OR published_at <= now())
    AND (expires_at IS NULL OR expires_at > now())
    OR public.has_permission(auth.uid(), 'notifications.manage')
  );
CREATE POLICY "Insert announcements - manager" ON public.announcements FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'notifications.manage'));
CREATE POLICY "Update announcements - manager" ON public.announcements FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'notifications.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'notifications.manage'));
CREATE POLICY "No hard delete announcements" ON public.announcements FOR DELETE TO authenticated USING (false);

-- Permissions
INSERT INTO public.permissions (key, module, name, description) VALUES
  ('notifications.view',   'notifications', 'View notifications',   'View notifications, templates and schedules'),
  ('notifications.manage', 'notifications', 'Manage notifications', 'Create/edit templates, schedules, announcements and send notifications')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r CROSS JOIN public.permissions p
WHERE
  (p.key = 'notifications.view'   AND r.key IN ('admin','coach','medical','physio','analyst','manager'))
  OR (p.key = 'notifications.manage' AND r.key IN ('admin','coach','manager'))
ON CONFLICT DO NOTHING;

-- Seed baseline templates for all notification types
INSERT INTO public.notification_templates (type, key, name, title_template, message_template, module_key) VALUES
  ('wellness_reminder',     'wellness_reminder_v1',     'Wellness reminder',       'Daily wellness check-in',        'Hi {player_first_name}, please complete your wellness check-in for {today}.', 'wellness'),
  ('wellness_escalation',   'wellness_escalation_v1',   'Wellness escalation',     'Wellness not submitted',         '{player_name} has not submitted the wellness check-in for {today}.',           'wellness'),
  ('srpe_reminder',         'srpe_reminder_v1',         'sRPE reminder',           'Log your session load',          'Hi {player_first_name}, please submit your sRPE for today''s session.',        'srpe'),
  ('srpe_escalation',       'srpe_escalation_v1',       'sRPE escalation',         'sRPE not submitted',             '{player_name} has not submitted sRPE for {today}.',                            'srpe'),
  ('corrective_assigned',   'corrective_assigned_v1',   'Program assigned',        'New program: {program_name}',    'You have been assigned {program_name} ({program_level}). Start when ready.',   'corrective'),
  ('corrective_reminder',   'corrective_reminder_v1',   'Program reminder',        '{program_name} - week {program_week}', 'Reminder: continue {program_name} (week {program_week}).',              'corrective'),
  ('corrective_escalation', 'corrective_escalation_v1', 'Program escalation',      'Program overdue',                '{player_name} has not progressed on {program_name}.',                          'corrective'),
  ('club_announcement',     'club_announcement_v1',     'Club announcement',       '{club_name}',                    '{club_name}: see latest announcement.',                                        NULL)
ON CONFLICT (key) DO NOTHING;
