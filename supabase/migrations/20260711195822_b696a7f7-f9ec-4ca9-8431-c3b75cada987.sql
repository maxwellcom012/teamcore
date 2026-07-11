
CREATE POLICY "Authenticated can read corrective media"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'corrective-media');

CREATE POLICY "Managers can upload corrective media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'corrective-media' AND public.has_permission(auth.uid(), 'corrective.manage'));

CREATE POLICY "Managers can update corrective media"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'corrective-media' AND public.has_permission(auth.uid(), 'corrective.manage'))
  WITH CHECK (bucket_id = 'corrective-media' AND public.has_permission(auth.uid(), 'corrective.manage'));

CREATE POLICY "Managers can delete corrective media"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'corrective-media' AND public.has_permission(auth.uid(), 'corrective.manage'));
