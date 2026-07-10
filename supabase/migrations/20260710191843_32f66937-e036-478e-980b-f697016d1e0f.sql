
CREATE TYPE public.sync_action AS ENUM ('create', 'update', 'delete');
CREATE TYPE public.sync_status AS ENUM ('pending', 'syncing', 'synced', 'failed', 'conflict');
CREATE TYPE public.sync_conflict_resolution AS ENUM ('server_wins', 'client_wins', 'manual', 'unresolved');

CREATE TABLE public.sync_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,             -- e.g. 'attendance_record', 'wellness_submission', 'srpe_submission', 'corrective_progress'
  action public.sync_action NOT NULL,
  entity_id UUID,                        -- target id if updating/deleting an existing row
  server_entity_id UUID,                 -- id assigned by the server after successful sync
  client_op_id TEXT NOT NULL,            -- idempotency key from the client
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status public.sync_status NOT NULL DEFAULT 'pending',
  retry_count INT NOT NULL DEFAULT 0,
  last_error TEXT,
  device_id TEXT,
  client_id TEXT,
  app_version TEXT,
  client_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  queued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_attempt_at TIMESTAMPTZ,
  synced_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_op_id)
);

GRANT SELECT, INSERT, UPDATE ON public.sync_queue TO authenticated;
GRANT ALL ON public.sync_queue TO service_role;

ALTER TABLE public.sync_queue ENABLE ROW LEVEL SECURITY;

CREATE INDEX sync_queue_user_idx ON public.sync_queue(user_id, status);
CREATE INDEX sync_queue_status_idx ON public.sync_queue(status);
CREATE INDEX sync_queue_entity_idx ON public.sync_queue(entity_type, entity_id);
CREATE INDEX sync_queue_pending_idx ON public.sync_queue(queued_at) WHERE status = 'pending';
CREATE INDEX sync_queue_device_idx ON public.sync_queue(device_id) WHERE device_id IS NOT NULL;

CREATE TRIGGER update_sync_queue_updated_at
  BEFORE UPDATE ON public.sync_queue
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "View own queue or staff"
  ON public.sync_queue FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_permission(auth.uid(), 'sync.view'));

CREATE POLICY "Insert own queue"
  ON public.sync_queue FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Update own queue or manager"
  ON public.sync_queue FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.has_permission(auth.uid(), 'sync.manage'))
  WITH CHECK (user_id = auth.uid() OR public.has_permission(auth.uid(), 'sync.manage'));

-- Conflicts (audit)
CREATE TABLE public.sync_conflicts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id UUID REFERENCES public.sync_queue(id) ON DELETE SET NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  incoming JSONB NOT NULL DEFAULT '{}'::jsonb,
  current JSONB NOT NULL DEFAULT '{}'::jsonb,
  reason TEXT,
  resolution public.sync_conflict_resolution NOT NULL DEFAULT 'server_wins',
  resolved_by UUID REFERENCES auth.users(id),
  resolved_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.sync_conflicts TO authenticated;
GRANT ALL ON public.sync_conflicts TO service_role;

ALTER TABLE public.sync_conflicts ENABLE ROW LEVEL SECURITY;

CREATE INDEX sync_conflicts_queue_idx ON public.sync_conflicts(queue_id);
CREATE INDEX sync_conflicts_entity_idx ON public.sync_conflicts(entity_type, entity_id);
CREATE INDEX sync_conflicts_user_idx ON public.sync_conflicts(user_id);
CREATE INDEX sync_conflicts_resolution_idx ON public.sync_conflicts(resolution);

CREATE TRIGGER update_sync_conflicts_updated_at
  BEFORE UPDATE ON public.sync_conflicts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "View conflicts - own or staff"
  ON public.sync_conflicts FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_permission(auth.uid(), 'sync.view'));

CREATE POLICY "Insert conflicts - own or manager"
  ON public.sync_conflicts FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.has_permission(auth.uid(), 'sync.manage'));

CREATE POLICY "Update conflicts - manager"
  ON public.sync_conflicts FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'sync.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'sync.manage'));

-- Permissions
INSERT INTO public.permissions (key, module, name, description) VALUES
  ('sync.view',   'sync', 'View sync queue',   'View sync queue and conflicts across users'),
  ('sync.manage', 'sync', 'Manage sync queue', 'Resolve conflicts and manage queue entries')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r CROSS JOIN public.permissions p
WHERE
  (p.key = 'sync.view'   AND r.key IN ('admin','manager','analyst'))
  OR (p.key = 'sync.manage' AND r.key IN ('admin','manager'))
ON CONFLICT DO NOTHING;
