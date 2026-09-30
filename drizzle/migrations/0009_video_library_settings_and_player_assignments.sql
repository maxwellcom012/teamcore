-- Video Library governance: club-wide settings, player assignments, and the
-- permissions that let players watch only what was assigned to them.

CREATE TABLE public.video_library_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton boolean NOT NULL DEFAULT true,
  players_enabled boolean NOT NULL DEFAULT true,
  players_can_download boolean NOT NULL DEFAULT false,
  staff_can_share boolean NOT NULL DEFAULT true,
  notify_on_assign boolean NOT NULL DEFAULT true,
  default_pre_roll_ms integer NOT NULL DEFAULT 3000,
  default_post_roll_ms integer NOT NULL DEFAULT 2000,
  max_clips_per_download integer NOT NULL DEFAULT 60,
  max_download_mb integer NOT NULL DEFAULT 2048,
  retention_days integer NOT NULL DEFAULT 90,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT video_library_settings_singleton UNIQUE (singleton)
);

GRANT SELECT ON public.video_library_settings TO authenticated;
GRANT INSERT, UPDATE ON public.video_library_settings TO authenticated;
GRANT ALL ON public.video_library_settings TO service_role;

ALTER TABLE public.video_library_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Signed-in users read video library settings"
ON public.video_library_settings FOR SELECT TO authenticated USING (true);

CREATE POLICY "Managers write video library settings"
ON public.video_library_settings FOR INSERT TO authenticated
WITH CHECK (public.has_permission(auth.uid(), 'video_library.settings'));

CREATE POLICY "Managers update video library settings"
ON public.video_library_settings FOR UPDATE TO authenticated
USING (public.has_permission(auth.uid(), 'video_library.settings'))
WITH CHECK (public.has_permission(auth.uid(), 'video_library.settings'));

CREATE TRIGGER video_library_settings_touch
BEFORE UPDATE ON public.video_library_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.video_library_settings (singleton) VALUES (true);

-- Who a playlist was assigned to -----------------------------------------

CREATE TABLE public.clip_playlist_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  playlist_id uuid NOT NULL REFERENCES public.clip_playlists(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  assigned_by uuid,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (playlist_id, player_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.clip_playlist_recipients TO authenticated;
GRANT ALL ON public.clip_playlist_recipients TO service_role;

ALTER TABLE public.clip_playlist_recipients ENABLE ROW LEVEL SECURITY;

-- The playlist owner manages assignments.
CREATE POLICY "Owners manage playlist recipients"
ON public.clip_playlist_recipients FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.clip_playlists p
  WHERE p.id = clip_playlist_recipients.playlist_id AND p.created_by = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.clip_playlists p
  WHERE p.id = clip_playlist_recipients.playlist_id AND p.created_by = auth.uid()
));

-- A player sees only their own assignment rows.
CREATE POLICY "Players read their own assignments"
ON public.clip_playlist_recipients FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.players pl
  WHERE pl.id = clip_playlist_recipients.player_id
    AND pl.profile_id = auth.uid()
    AND pl.deleted_at IS NULL
));

-- Staff with library access can see who received what.
CREATE POLICY "Staff read playlist recipients"
ON public.clip_playlist_recipients FOR SELECT TO authenticated
USING (public.has_permission(auth.uid(), 'video_library.assign'));

-- Assigned players can read the playlist and its items ---------------------

CREATE OR REPLACE FUNCTION public.is_playlist_recipient(_playlist_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.clip_playlist_recipients r
    JOIN public.players pl ON pl.id = r.player_id
    WHERE r.playlist_id = _playlist_id
      AND pl.profile_id = _user_id
      AND pl.deleted_at IS NULL
  )
  AND EXISTS (
    SELECT 1 FROM public.video_library_settings s WHERE s.players_enabled
  );
$$;

CREATE POLICY "Assigned players read the playlist"
ON public.clip_playlists FOR SELECT TO authenticated
USING (public.is_playlist_recipient(id, auth.uid()));

CREATE POLICY "Assigned players read playlist items"
ON public.clip_playlist_items FOR SELECT TO authenticated
USING (public.is_playlist_recipient(playlist_id, auth.uid()));

-- Permissions --------------------------------------------------------------

INSERT INTO public.permissions (key, module, name, description) VALUES
  ('video_library.assign', 'stats', 'Assign video playlists', 'Assign clip playlists to individual players'),
  ('video_library.settings', 'stats', 'Manage video library settings', 'Control sharing, downloads and clip defaults for the video library')
ON CONFLICT (key) DO NOTHING;

-- Staff roles that already run the library get the new capabilities.
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name IN ('Administrator', 'Coach', 'Performance Analyst')
  AND p.key = 'video_library.assign'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'Administrator'
  AND p.key = 'video_library.settings'
ON CONFLICT DO NOTHING;

-- Players can open the library; RLS still limits them to assigned playlists.
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'Player'
  AND p.key = 'video_library.view'
ON CONFLICT DO NOTHING;