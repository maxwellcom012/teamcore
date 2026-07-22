-- Cleanup match_event_type enum: collapse redundant values into Core + Outcome + Metadata pattern.
-- Tables are empty; recreate the type safely.

ALTER TABLE public.match_events ALTER COLUMN event_type DROP DEFAULT;
ALTER TABLE public.match_possessions ALTER COLUMN ended_with DROP DEFAULT;

ALTER TYPE public.match_event_type RENAME TO match_event_type__old;

CREATE TYPE public.match_event_type AS ENUM (
  'pass', 'pass_key', 'cross', 'through_ball', 'long_ball',
  'dribble', 'chance_created',
  'shot', 'goal', 'assist', 'own_goal', 'penalty',
  'tackle', 'interception', 'clearance', 'block', 'save',
  'duel', 'aerial_duel',
  'turnover_won', 'turnover_lost',
  'foul_committed', 'foul_won', 'offside',
  'yellow_card', 'red_card', 'second_yellow',
  'goal_kick', 'throw_in', 'corner_won', 'corner_conceded',
  'substitution_in', 'substitution_out',
  'possession_start', 'possession_end',
  'note'
);

ALTER TABLE public.match_events
  ALTER COLUMN event_type TYPE public.match_event_type USING event_type::text::public.match_event_type;

ALTER TABLE public.match_possessions
  ALTER COLUMN ended_with TYPE public.match_event_type USING ended_with::text::public.match_event_type;

DROP TYPE public.match_event_type__old;