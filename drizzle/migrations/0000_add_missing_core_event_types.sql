-- Add the essential restart and discipline event types that the analysis
-- engine already reads but that no analyst could tag, because no
-- configuration row existed for them. Rows are non-system so they stay fully
-- editable in Match Analysis Settings. No schema change, no data rewrite.

insert into public.match_event_types
  (key, label, category_key, is_enabled, is_visible, sort_order, hotkey,
   needs_start, needs_end, needs_receiver, needs_player, color_class,
   metadata_fields, is_system, icon_key, needs_notes, outcome_required,
   supports_sequence)
values
  ('corner_won',      'Corner Won',      'set_pieces', true, true, 10, null, true,  false, false, false, 'bg-sky-500',     '[]'::jsonb, false, null, false, false, false),
  ('corner_conceded', 'Corner Conceded', 'set_pieces', true, true, 20, null, true,  false, false, false, 'bg-slate-500',   '[]'::jsonb, false, null, false, false, false),
  ('free_kick',       'Free Kick',       'set_pieces', true, true, 30, null, true,  true,  false, true,  'bg-emerald-500', '[]'::jsonb, false, null, false, true,  true),
  ('throw_in',        'Throw-in',        'set_pieces', true, true, 40, null, true,  true,  false, true,  'bg-teal-500',    '[]'::jsonb, false, null, false, true,  true),
  ('goal_kick',       'Goal Kick',       'set_pieces', true, true, 50, null, true,  true,  false, true,  'bg-indigo-500',  '[]'::jsonb, false, null, false, true,  true)
on conflict (key) do nothing;

-- Discipline: cards were configured but hidden, so they could never be tagged.
update public.match_event_types
set is_enabled = true, is_visible = true
where key in ('yellow_card', 'red_card', 'second_yellow');

-- Result options only where a result genuinely exists. Corners and cards carry
-- no result, so none are configured for them.
insert into public.match_event_outcome_options
  (event_type_key, value, label, is_enabled, sort_order, description,
   is_positive, is_negative, counts_as_attempt, counts_as_success,
   counts_as_failure, counts_as_goal, counts_as_on_target, counts_as_blocked,
   is_legacy)
select t.key, o.value, o.label, true, o.sort_order, o.description,
       o.is_positive, o.is_negative, true, o.success, o.failure,
       false, false, false, false
from (values ('free_kick'), ('throw_in'), ('goal_kick')) as t(key)
cross join (values
  ('successful',   'Successful',   10, 'Retained by us.',        true,  false, true,  false),
  ('unsuccessful', 'Unsuccessful', 20, 'Possession was lost.',   false, true,  false, true)
) as o(value, label, sort_order, description, is_positive, is_negative, success, failure)
on conflict (event_type_key, value) do nothing;