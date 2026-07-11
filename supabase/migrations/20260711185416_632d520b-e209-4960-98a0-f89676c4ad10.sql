INSERT INTO public.site_settings (category, key, value, description, is_secret)
VALUES
  ('system', 'training_load_submission_days', '{"days": 30}'::jsonb,
   'Maximum age (in days) of an attendance session that a player is still allowed to submit RPE for.', false),
  ('system', 'training_load_edit_window_hours', '{"hours": 48}'::jsonb,
   'Number of hours after their first RPE submission during which a player can edit their own value. Staff with srpe.manage can always edit.', false)
ON CONFLICT DO NOTHING;