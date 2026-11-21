DROP POLICY IF EXISTS "Authenticated can view event categories" ON public.match_event_categories;
CREATE POLICY "Active users can view event categories" ON public.match_event_categories FOR SELECT TO authenticated USING (public.get_profile_status(auth.uid()) = 'active');
DROP POLICY IF EXISTS "Authenticated can view event outcome options" ON public.match_event_outcome_options;
CREATE POLICY "Active users can view event outcome options" ON public.match_event_outcome_options FOR SELECT TO authenticated USING (public.get_profile_status(auth.uid()) = 'active');
DROP POLICY IF EXISTS "Authenticated can view event types" ON public.match_event_types;
CREATE POLICY "Active users can view event types" ON public.match_event_types FOR SELECT TO authenticated USING (public.get_profile_status(auth.uid()) = 'active');