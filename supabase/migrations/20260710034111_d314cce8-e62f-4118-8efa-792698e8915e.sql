
-- =====================================================================
-- 0001_identity — profiles, roles, permissions, user_roles + helpers
-- =====================================================================

-- ---------- Shared helpers ----------
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------- Enums ----------
DO $$ BEGIN
  CREATE TYPE public.profile_status AS ENUM ('active', 'invited', 'suspended', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- profiles ----------
CREATE TABLE public.profiles (
  id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email         TEXT,
  full_name     TEXT,
  display_name  TEXT,
  avatar_url    TEXT,
  phone         TEXT,
  locale        TEXT,
  timezone      TEXT,
  status        public.profile_status NOT NULL DEFAULT 'active',
  last_login_at    TIMESTAMPTZ,
  last_activity_at TIMESTAMPTZ,
  login_count      INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ---------- roles ----------
CREATE TABLE public.roles (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key          TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  description  TEXT,
  is_system    BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.roles TO authenticated;
GRANT ALL ON public.roles TO service_role;

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

-- ---------- permissions ----------
CREATE TABLE public.permissions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key          TEXT NOT NULL UNIQUE,
  module       TEXT NOT NULL,
  name         TEXT NOT NULL,
  description  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.permissions TO authenticated;
GRANT ALL ON public.permissions TO service_role;

ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;

-- ---------- role_permissions ----------
CREATE TABLE public.role_permissions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id        UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id  UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (role_id, permission_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.role_permissions TO authenticated;
GRANT ALL ON public.role_permissions TO service_role;

ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_role_permissions_role ON public.role_permissions(role_id);
CREATE INDEX idx_role_permissions_permission ON public.role_permissions(permission_id);

-- ---------- user_roles ----------
CREATE TABLE public.user_roles (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role_id     UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_user_roles_user ON public.user_roles(user_id);
CREATE INDEX idx_user_roles_role ON public.user_roles(role_id);

-- ---------- Security-definer helpers (avoid RLS recursion) ----------
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role_key TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = _user_id AND r.key = _role_key
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(_user_id UUID, _permission_key TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.role_permissions rp ON rp.role_id = ur.role_id
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE ur.user_id = _user_id AND p.key = _permission_key
  );
$$;

-- ---------- Login telemetry ----------
CREATE OR REPLACE FUNCTION public.record_login(_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
     SET last_login_at    = now(),
         last_activity_at = now(),
         login_count      = login_count + 1
   WHERE id = _user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.touch_activity(_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
     SET last_activity_at = now()
   WHERE id = _user_id;
END;
$$;

-- ---------- Auto-create profile on signup ----------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, display_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------- updated_at triggers ----------
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_roles_updated_at
  BEFORE UPDATE ON public.roles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_permissions_updated_at
  BEFORE UPDATE ON public.permissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_role_permissions_updated_at
  BEFORE UPDATE ON public.role_permissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_user_roles_updated_at
  BEFORE UPDATE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================================
-- RLS Policies
-- =====================================================================

-- profiles
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Admins can view all profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Admins can update any profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert profiles"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete profiles"
  ON public.profiles FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- roles
CREATE POLICY "Authenticated can view roles"
  ON public.roles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can insert roles"
  ON public.roles FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update roles"
  ON public.roles FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') AND is_system = false)
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete roles"
  ON public.roles FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') AND is_system = false);

-- permissions
CREATE POLICY "Authenticated can view permissions"
  ON public.permissions FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins manage permissions"
  ON public.permissions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- role_permissions
CREATE POLICY "Authenticated can view role_permissions"
  ON public.role_permissions FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins manage role_permissions"
  ON public.role_permissions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- user_roles
CREATE POLICY "Users can view own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all user_roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage user_roles"
  ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- =====================================================================
-- Seed built-in roles
-- =====================================================================
INSERT INTO public.roles (key, name, description, is_system) VALUES
  ('admin',   'Administrator',    'Full access to every module and setting.', true),
  ('coach',   'Coach',            'Manages training, attendance and programs.', true),
  ('medical', 'Medical Staff',    'Manages injuries, wellness and rehab programs.', true),
  ('analyst', 'Performance Analyst', 'Reads training load, ACWR and wellness analytics.', true),
  ('staff',   'Club Staff',       'General staff access to operational modules.', true),
  ('player',  'Player',           'Self-service access to own data and assignments.', true)
ON CONFLICT (key) DO NOTHING;

-- =====================================================================
-- Seed permission catalog (starter set — extended per module later)
-- =====================================================================
INSERT INTO public.permissions (key, module, name, description) VALUES
  -- players
  ('players.view',   'players', 'View players',   'View the squad roster.'),
  ('players.manage', 'players', 'Manage players', 'Create, edit and archive players.'),
  -- attendance
  ('attendance.view',   'attendance', 'View attendance',   'View attendance records.'),
  ('attendance.manage', 'attendance', 'Manage attendance', 'Record and edit attendance.'),
  -- wellness
  ('wellness.submit', 'wellness', 'Submit wellness',  'Submit own wellness surveys.'),
  ('wellness.view',   'wellness', 'View wellness',    'View squad wellness data.'),
  ('wellness.manage', 'wellness', 'Manage wellness',  'Configure wellness questions and scoring.'),
  -- corrective
  ('corrective.view',    'corrective', 'View programs',   'View corrective programs.'),
  ('corrective.manage',  'corrective', 'Manage programs', 'Create and assign corrective programs.'),
  ('corrective.complete','corrective', 'Complete programs', 'Complete assigned corrective exercises.'),
  -- srpe / load
  ('srpe.submit', 'srpe', 'Submit sRPE', 'Submit own sRPE entries.'),
  ('srpe.view',   'srpe', 'View sRPE',   'View squad sRPE and load data.'),
  ('load.view',   'training_load', 'View training load', 'View ACWR and load analytics.'),
  -- seasons
  ('seasons.view',   'seasons', 'View seasons',   'View seasons.'),
  ('seasons.manage', 'seasons', 'Manage seasons', 'Create and activate seasons.'),
  -- notifications
  ('notifications.view',    'notifications', 'View notifications',   'View own notifications.'),
  ('notifications.manage',  'notifications', 'Manage notifications', 'Manage templates, schedules and announcements.'),
  -- injuries
  ('injuries.view',   'injuries', 'View injuries',   'View injury registry.'),
  ('injuries.manage', 'injuries', 'Manage injuries', 'Create and update injury records.'),
  -- admin
  ('users.view',       'admin', 'View users',        'View user list and profiles.'),
  ('users.manage',     'admin', 'Manage users',      'Invite, edit and deactivate users.'),
  ('roles.manage',     'admin', 'Manage roles',      'Create and edit roles and permissions.'),
  ('settings.view',    'admin', 'View settings',     'View site settings.'),
  ('settings.manage',  'admin', 'Manage settings',   'Edit site settings, modules and templates.'),
  ('audit.view',       'admin', 'View audit logs',   'Read the audit trail.')
ON CONFLICT (key) DO NOTHING;

-- Grant all permissions to admin role
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.key = 'admin'
ON CONFLICT DO NOTHING;
