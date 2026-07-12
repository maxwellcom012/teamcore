
CREATE TABLE public.auth_settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE,
  allow_signup BOOLEAN NOT NULL DEFAULT TRUE,
  allow_password_reset BOOLEAN NOT NULL DEFAULT TRUE,
  min_password_length INTEGER NOT NULL DEFAULT 8 CHECK (min_password_length BETWEEN 6 AND 72),
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  sign_in_message TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id),
  CONSTRAINT auth_settings_singleton CHECK (id = TRUE)
);

GRANT SELECT ON public.auth_settings TO anon, authenticated;
GRANT UPDATE ON public.auth_settings TO authenticated;
GRANT ALL ON public.auth_settings TO service_role;

ALTER TABLE public.auth_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read auth settings"
  ON public.auth_settings FOR SELECT
  TO anon, authenticated USING (true);

CREATE POLICY "Managers can update auth settings"
  ON public.auth_settings FOR UPDATE
  TO authenticated
  USING (has_permission(auth.uid(), 'settings.manage'))
  WITH CHECK (has_permission(auth.uid(), 'settings.manage'));

INSERT INTO public.auth_settings (id) VALUES (TRUE) ON CONFLICT DO NOTHING;

CREATE TRIGGER update_auth_settings_updated_at
  BEFORE UPDATE ON public.auth_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.get_public_branding()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_object_agg(key, value), '{}'::jsonb)
  FROM public.site_settings
  WHERE category = 'club'
    AND key IN ('name','tagline','theme','logo_url');
$$;

GRANT EXECUTE ON FUNCTION public.get_public_branding() TO anon, authenticated;
