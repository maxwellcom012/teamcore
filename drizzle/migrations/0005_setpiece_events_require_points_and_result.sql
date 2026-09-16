-- Restarts and clearances now capture start point, end point and a result so
-- the set-piece / GK maps can draw direction and compute completion rates.
update public.match_event_types
set needs_start = true,
    needs_end = true,
    outcome_required = true,
    updated_at = now()
where key in ('goal_kick','throw_in','corner_won','corner_conceded','clearance');

-- Corner deliveries had no result options at all; add success/failure values.
insert into public.match_event_outcome_options
  (event_type_key, value, label, is_enabled, sort_order, counts_as_attempt, counts_as_success, counts_as_failure, is_positive, is_negative)
values
  ('corner_won','successful','Delivery completed', true, 20, true, true, false, true, false),
  ('corner_won','unsuccessful','Delivery lost', true, 30, true, false, true, false, true),
  ('corner_conceded','successful','Defended', true, 20, true, true, false, true, false),
  ('corner_conceded','unsuccessful','Conceded chance', true, 30, true, false, true, false, true)
on conflict do nothing;

-- Keep the historical "Recorded" (neutral) value readable for already tagged
-- events, but stop offering it for new tagging.
update public.match_event_outcome_options
set is_enabled = false,
    is_legacy = true,
    updated_at = now()
where value = 'neutral'
  and event_type_key in ('goal_kick','throw_in','corner_won','corner_conceded','clearance');