
-- 1) attendance_records: restrict SELECT to staff with permission OR the player themself
DROP POLICY IF EXISTS "Authenticated can view attendance records" ON public.attendance_records;
CREATE POLICY "Staff or self can view attendance records"
ON public.attendance_records
FOR SELECT
TO authenticated
USING (
  public.has_permission(auth.uid(), 'attendance.view')
  OR EXISTS (
    SELECT 1 FROM public.players p
    WHERE p.id = attendance_records.player_id
      AND p.profile_id = auth.uid()
      AND p.deleted_at IS NULL
  )
);

-- 2) auth_settings: authenticated users only (drop anon read)
DROP POLICY IF EXISTS "Anyone can read auth settings" ON public.auth_settings;
CREATE POLICY "Authenticated can read auth settings"
ON public.auth_settings
FOR SELECT
TO authenticated
USING (true);

-- 3) corrective_program_exercises: staff with corrective.view OR players with an assignment to the program
DROP POLICY IF EXISTS "Auth view program exercises" ON public.corrective_program_exercises;
CREATE POLICY "Staff or assigned players view program exercises"
ON public.corrective_program_exercises
FOR SELECT
TO authenticated
USING (
  public.has_permission(auth.uid(), 'corrective.view')
  OR EXISTS (
    SELECT 1
    FROM public.corrective_assignments ca
    JOIN public.players p ON p.id = ca.player_id
    WHERE ca.program_id = corrective_program_exercises.program_id
      AND ca.deleted_at IS NULL
      AND p.profile_id = auth.uid()
      AND p.deleted_at IS NULL
  )
);

-- 4) notification_schedules: staff with notifications.manage
DROP POLICY IF EXISTS "Auth view schedules" ON public.notification_schedules;
CREATE POLICY "Managers can view schedules"
ON public.notification_schedules
FOR SELECT
TO authenticated
USING (public.has_permission(auth.uid(), 'notifications.manage'));

-- 5) notification_templates: staff with notifications.manage
DROP POLICY IF EXISTS "Auth view templates" ON public.notification_templates;
CREATE POLICY "Managers can view templates"
ON public.notification_templates
FOR SELECT
TO authenticated
USING (public.has_permission(auth.uid(), 'notifications.manage'));

-- 6) permissions / role_permissions / roles: admins only (client uses has_permission SECURITY DEFINER RPC, not table reads)
DROP POLICY IF EXISTS "Authenticated can view permissions" ON public.permissions;
CREATE POLICY "Admins can view permissions"
ON public.permissions
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Authenticated can view role_permissions" ON public.role_permissions;
CREATE POLICY "Admins can view role_permissions"
ON public.role_permissions
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Authenticated can view roles" ON public.roles;
CREATE POLICY "Admins can view roles"
ON public.roles
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
