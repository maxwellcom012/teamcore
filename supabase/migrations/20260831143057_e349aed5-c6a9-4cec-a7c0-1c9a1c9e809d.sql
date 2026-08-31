-- 1. Classification metadata on outcome options (additive only)
ALTER TABLE public.match_event_outcome_options
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS is_positive boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_negative boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS counts_as_attempt boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS counts_as_success boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS counts_as_failure boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS counts_as_goal boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS counts_as_on_target boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS counts_as_blocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_legacy boolean NOT NULL DEFAULT false;

-- 2. Backfill generic classification for every existing option
UPDATE public.match_event_outcome_options
   SET counts_as_success = true, is_positive = true
 WHERE value = 'successful';

UPDATE public.match_event_outcome_options
   SET counts_as_failure = true, is_negative = true
 WHERE value = 'unsuccessful';

-- 3. Shot: mark the generic options as legacy, disabled for future tagging.
--    Their historical meaning is the one the app has always displayed:
--    successful = On Target, unsuccessful = Off Target, neutral = unclassified.
UPDATE public.match_event_outcome_options
   SET is_legacy = true,
       is_enabled = false,
       label = 'On Target (legacy)',
       description = 'Historical Shot result recorded before football-specific results existed. The app has always displayed it as "On target", so it is classified as an on-target attempt.',
       counts_as_on_target = true,
       counts_as_success = true,
       is_positive = true,
       sort_order = 100
 WHERE event_type_key = 'shot' AND value = 'successful';

UPDATE public.match_event_outcome_options
   SET is_legacy = true,
       is_enabled = false,
       label = 'Off Target (legacy)',
       description = 'Historical Shot result. The app has always displayed it as "Off target", so it is classified as an off-target attempt.',
       counts_as_failure = true,
       is_negative = true,
       sort_order = 110
 WHERE event_type_key = 'shot' AND value = 'unsuccessful';

UPDATE public.match_event_outcome_options
   SET is_legacy = true,
       is_enabled = false,
       label = 'Recorded (legacy, unclassified)',
       description = 'Historical Shot rows with no football result recorded. Counted as a shot attempt only; never assumed to be on or off target.',
       counts_as_attempt = true,
       counts_as_success = false,
       counts_as_failure = false,
       counts_as_on_target = false,
       sort_order = 120
 WHERE event_type_key = 'shot' AND value = 'neutral';

-- 4. Shot: restore the football-specific taxonomy
INSERT INTO public.match_event_outcome_options
  (event_type_key, value, label, description, is_enabled, sort_order,
   is_positive, is_negative, counts_as_attempt, counts_as_success,
   counts_as_failure, counts_as_goal, counts_as_on_target, counts_as_blocked)
VALUES
  ('shot','goal','Goal','The shot resulted in a goal.',true,10,true,false,true,true,false,true,true,false),
  ('shot','on_target','On Target','A shot directed towards the goal requiring a goalkeeper action, but not scored.',true,20,true,false,true,true,false,false,true,false),
  ('shot','off_target','Off Target','A shot that missed the goal without being blocked.',true,30,false,true,true,false,true,false,false,false),
  ('shot','blocked','Blocked','The shot was blocked by an outfield defender before reaching the goal.',true,40,false,true,true,false,true,false,false,true)
ON CONFLICT (event_type_key, value) DO NOTHING;

-- 5. Shot requires a result going forward
UPDATE public.match_event_types SET outcome_required = true WHERE key = 'shot';