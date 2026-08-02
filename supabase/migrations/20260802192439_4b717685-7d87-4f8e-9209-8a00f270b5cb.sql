CREATE POLICY "Players can view sessions they attended"
ON public.attendance_sessions FOR SELECT TO authenticated
USING (
  deleted_at IS NULL
  AND EXISTS (
    SELECT 1 FROM public.attendance_records ar
    JOIN public.players p ON p.id = ar.player_id
    WHERE ar.session_id = attendance_sessions.id
      AND p.profile_id = auth.uid()
      AND p.deleted_at IS NULL
  )
);