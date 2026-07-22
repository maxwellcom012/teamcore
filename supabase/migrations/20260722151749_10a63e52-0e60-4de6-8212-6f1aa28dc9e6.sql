INSERT INTO public.module_settings (module_key, display_name, description, icon, is_active, sort_order)
VALUES (
  'player_state',
  'Player State',
  'Unified readiness + training-load intelligence (ACWR, Monotony, Readiness-adjusted load)',
  'HeartPulse',
  true,
  55
)
ON CONFLICT (module_key) DO NOTHING;