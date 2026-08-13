CREATE POLICY "Delete submissions - managers only"
ON public.wellness_submissions FOR DELETE TO authenticated
USING (public.has_permission(auth.uid(), 'wellness.manage'));

CREATE POLICY "Delete answers - managers only"
ON public.wellness_answers FOR DELETE TO authenticated
USING (public.has_permission(auth.uid(), 'wellness.manage'));

GRANT DELETE ON public.wellness_submissions TO authenticated;
GRANT DELETE ON public.wellness_answers TO authenticated;