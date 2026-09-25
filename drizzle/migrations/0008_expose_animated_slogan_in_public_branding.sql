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
    AND key IN ('name','tagline','slogan','theme','logo_url');
$$;

GRANT EXECUTE ON FUNCTION public.get_public_branding() TO anon, authenticated;