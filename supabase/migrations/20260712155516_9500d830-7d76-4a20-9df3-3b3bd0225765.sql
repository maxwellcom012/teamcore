DELETE FROM public.site_settings
WHERE (category, key) IN (
  ('club', 'short_name'),
  ('club', 'primary_color'),
  ('system', 'language'),
  ('system', 'timezone'),
  ('system', 'date_format'),
  ('system', 'week_start'),
  ('notifications_behavior', 'push_enabled'),
  ('notifications_behavior', 'sound_enabled'),
  ('notifications_behavior', 'vibration_enabled'),
  ('notifications_behavior', 'persistent_enabled'),
  ('notifications_behavior', 'quiet_hours')
);

INSERT INTO public.site_settings (category, key, value, description, is_secret) VALUES
  ('club', 'tagline', to_jsonb('Club Operations'::text), 'Line shown under the club name', false),
  ('club', 'theme',   to_jsonb('pitch'::text),          'Visual theme: pitch, midnight, sunset, ocean', false)
ON CONFLICT (category, key) DO NOTHING;

DROP POLICY IF EXISTS "club-assets read" ON storage.objects;
CREATE POLICY "club-assets read"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'club-assets');

DROP POLICY IF EXISTS "club-assets managers insert" ON storage.objects;
CREATE POLICY "club-assets managers insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'club-assets' AND public.has_permission(auth.uid(), 'settings.manage'));

DROP POLICY IF EXISTS "club-assets managers update" ON storage.objects;
CREATE POLICY "club-assets managers update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'club-assets' AND public.has_permission(auth.uid(), 'settings.manage'));

DROP POLICY IF EXISTS "club-assets managers delete" ON storage.objects;
CREATE POLICY "club-assets managers delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'club-assets' AND public.has_permission(auth.uid(), 'settings.manage'));