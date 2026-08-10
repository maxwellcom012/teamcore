CREATE POLICY "Players can update their own sRPE"
ON public.srpe_submissions
FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.players p
  WHERE p.id = srpe_submissions.player_id AND p.profile_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.players p
  WHERE p.id = srpe_submissions.player_id AND p.profile_id = auth.uid()
));