ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS attack_direction jsonb;

COMMENT ON COLUMN public.matches.attack_direction IS 'Per-period attacking direction of our team on the tagging canvas, e.g. {"first_half":"right","second_half":"left"}. NULL = auto-detect from events.';

UPDATE public.matches
SET attack_direction = '{"first_half":"left","second_half":"right"}'::jsonb
WHERE opponent_name ILIKE '%migori%' AND attack_direction IS NULL;

UPDATE public.matches m
SET attack_direction = '{"first_half":"right","second_half":"left"}'::jsonb
WHERE attack_direction IS NULL
  AND EXISTS (SELECT 1 FROM public.match_events e WHERE e.match_id = m.id);