
-- 1) Add admin-approval switch to auth settings
ALTER TABLE public.auth_settings
  ADD COLUMN IF NOT EXISTS require_admin_approval boolean NOT NULL DEFAULT false;

-- Ensure singleton row exists
INSERT INTO public.auth_settings (id) VALUES (true)
ON CONFLICT (id) DO NOTHING;

-- 2) Update handle_new_user trigger to set status='invited' when admin approval is on
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_require_approval boolean;
  v_status text;
BEGIN
  SELECT COALESCE(require_admin_approval, false)
    INTO v_require_approval
    FROM public.auth_settings
   WHERE id = true;

  IF COALESCE(v_require_approval, false) THEN
    v_status := 'invited';
  ELSE
    v_status := 'active';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, display_name, avatar_url, status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url',
    v_status::public.profile_status
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$function$;

-- Ensure the trigger exists on auth.users (idempotent)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3) Helper: fetch current profile status (SECURITY DEFINER for post-signin gate)
CREATE OR REPLACE FUNCTION public.get_profile_status(_user_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT status::text FROM public.profiles WHERE id = _user_id;
$function$;

GRANT EXECUTE ON FUNCTION public.get_profile_status(uuid) TO authenticated;
