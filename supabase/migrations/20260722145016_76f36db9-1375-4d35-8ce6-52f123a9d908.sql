INSERT INTO public.permissions (key, module, name, description) VALUES
  ('injuries.export', 'injuries', 'Export Injuries', 'Export injuries data to file'),
  ('load.manage', 'srpe', 'Manage Training Load', 'Manage training load records')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.key = 'admin' AND p.key IN ('injuries.export', 'load.manage')
ON CONFLICT DO NOTHING;