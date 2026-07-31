DROP POLICY IF EXISTS "View players" ON public.players;
CREATE POLICY "View players" ON public.players
FOR SELECT TO authenticated
USING (
  (deleted_at IS NULL AND (
    public.has_permission(auth.uid(), 'players.view')
    OR public.has_permission(auth.uid(), 'players.manage')
    OR profile_id = auth.uid()
  ))
  OR public.has_permission(auth.uid(), 'players.manage')
);

DROP POLICY IF EXISTS "Authenticated can view non-deleted sessions" ON public.attendance_sessions;
CREATE POLICY "Authenticated can view non-deleted sessions" ON public.attendance_sessions
FOR SELECT TO authenticated
USING (
  (deleted_at IS NULL AND (
    public.has_permission(auth.uid(), 'attendance.view')
    OR public.has_permission(auth.uid(), 'attendance.manage')
  ))
  OR public.has_permission(auth.uid(), 'attendance.manage')
);