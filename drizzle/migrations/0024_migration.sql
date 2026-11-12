-- Tighten read access on settings tables and club branding files.

-- Wellness questions: only users who submit, view or manage wellness.
DROP POLICY IF EXISTS "Auth can view questions" ON public.wellness_questions;
CREATE POLICY "Wellness users can view questions"
  ON public.wellness_questions FOR SELECT TO authenticated
  USING (
    public.get_profile_status(auth.uid()) = 'active'
    AND (
      public.has_permission(auth.uid(), 'wellness.submit')
      OR public.has_permission(auth.uid(), 'wellness.view')
      OR public.has_permission(auth.uid(), 'wellness.manage')
      OR public.has_permission(auth.uid(), 'wellness.export')
      OR public.has_permission(auth.uid(), 'settings.manage')
    )
  );

-- Match analysis settings: only match-analysis staff.
DROP POLICY IF EXISTS "Staff can read match analysis settings" ON public.match_analysis_settings;
CREATE POLICY "Match analysis staff can read settings"
  ON public.match_analysis_settings FOR SELECT TO authenticated
  USING (
    public.get_profile_status(auth.uid()) = 'active'
    AND (
      public.has_permission(auth.uid(), 'match_analysis.view')
      OR public.has_permission(auth.uid(), 'match_analysis.tag')
      OR public.has_permission(auth.uid(), 'match_analysis.manage')
      OR public.has_permission(auth.uid(), 'match_analysis.settings')
      OR public.has_permission(auth.uid(), 'settings.manage')
    )
  );

-- Video library settings: only video library users.
DROP POLICY IF EXISTS "Signed-in users read video library settings" ON public.video_library_settings;
CREATE POLICY "Video library users read settings"
  ON public.video_library_settings FOR SELECT TO authenticated
  USING (
    public.get_profile_status(auth.uid()) = 'active'
    AND (
      public.has_permission(auth.uid(), 'video_library.view')
      OR public.has_permission(auth.uid(), 'video_library.assign')
      OR public.has_permission(auth.uid(), 'video_library.download')
      OR public.has_permission(auth.uid(), 'video_library.settings')
      OR public.has_permission(auth.uid(), 'settings.manage')
    )
  );

-- Club assets: active users may read only the current club logo; managers read all.
CREATE OR REPLACE FUNCTION public.is_current_club_asset(_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.site_settings
    WHERE category = 'club' AND key = 'logo_url'
      AND jsonb_typeof(value) = 'string'
      AND value #>> '{}' = _name
  )
$$;
REVOKE ALL ON FUNCTION public.is_current_club_asset(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_club_asset(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "club-assets read" ON storage.objects;
CREATE POLICY "club-assets read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'club-assets'
    AND (
      public.has_permission((select auth.uid()), 'settings.manage')
      OR (
        public.get_profile_status((select auth.uid())) = 'active'
        AND public.is_current_club_asset(name)
      )
    )
  );