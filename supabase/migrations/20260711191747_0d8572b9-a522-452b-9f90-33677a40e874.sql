DROP POLICY IF EXISTS "No delete of questions" ON public.wellness_questions;
CREATE POLICY "Managers manage questions - delete" ON public.wellness_questions
FOR DELETE TO authenticated
USING (has_permission(auth.uid(), 'wellness.manage'));