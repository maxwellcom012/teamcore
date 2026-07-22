-- Add player_state to module_key enum
ALTER TYPE public.module_key ADD VALUE IF NOT EXISTS 'player_state';

-- Add new permissions for Player State
INSERT INTO public.permissions (key, module, name, description) VALUES
  ('player_state.view',   'player_state', 'View Player State',   'View unified readiness + training-load intelligence'),
  ('player_state.manage', 'player_state', 'Manage Player State', 'Manage Player State configuration and exports')
ON CONFLICT (key) DO NOTHING;

-- Grant player_state.view to admin, coach, analyst by default (not staff, not player)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE p.key = 'player_state.view'
  AND r.key IN ('admin', 'coach', 'analyst')
ON CONFLICT DO NOTHING;

-- Grant player_state.manage only to admin
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE p.key = 'player_state.manage'
  AND r.key = 'admin'
ON CONFLICT DO NOTHING;