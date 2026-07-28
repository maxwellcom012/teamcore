
DROP POLICY IF EXISTS "Authenticated can read player photos" ON storage.objects;
CREATE POLICY "Staff or owner can read player photos"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'player-photos'
  AND (
    public.has_permission(auth.uid(), 'players.view')
    OR EXISTS (
      SELECT 1 FROM public.players p
      WHERE p.profile_id = auth.uid() AND p.photo_path = storage.objects.name
    )
  )
);

DROP POLICY IF EXISTS "Authenticated can read corrective media" ON storage.objects;
CREATE POLICY "Corrective users can read corrective media"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'corrective-media'
  AND (
    public.has_permission(auth.uid(), 'corrective.view')
    OR public.has_permission(auth.uid(), 'corrective.manage')
    OR public.has_permission(auth.uid(), 'corrective.complete')
  )
);

DROP POLICY IF EXISTS "Signed-in users can view modules" ON public.module_settings;
CREATE POLICY "Managers can view modules"
ON public.module_settings FOR SELECT TO authenticated
USING (public.has_permission(auth.uid(), 'settings.manage'));

DROP POLICY IF EXISTS "Authenticated can read auth settings" ON public.auth_settings;
CREATE POLICY "Managers can read auth settings"
ON public.auth_settings FOR SELECT TO authenticated
USING (public.has_permission(auth.uid(), 'settings.manage'));
