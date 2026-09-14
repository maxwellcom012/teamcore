CREATE TABLE public.clip_playlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  is_shared boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.clip_playlists TO authenticated;
GRANT ALL ON public.clip_playlists TO service_role;

ALTER TABLE public.clip_playlists ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage their playlists"
ON public.clip_playlists FOR ALL TO authenticated
USING (created_by = auth.uid())
WITH CHECK (created_by = auth.uid());

CREATE POLICY "Staff read shared playlists"
ON public.clip_playlists FOR SELECT TO authenticated
USING (is_shared AND NOT public.is_player(auth.uid()));

CREATE TABLE public.clip_playlist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  playlist_id uuid NOT NULL REFERENCES public.clip_playlists(id) ON DELETE CASCADE,
  order_index integer NOT NULL DEFAULT 0,
  kind text NOT NULL DEFAULT 'event',
  match_id uuid REFERENCES public.matches(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.match_events(id) ON DELETE CASCADE,
  sequence_id uuid,
  label text,
  in_offset_ms integer,
  out_offset_ms integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX clip_playlist_items_playlist_idx ON public.clip_playlist_items (playlist_id, order_index);
CREATE INDEX clip_playlist_items_event_idx ON public.clip_playlist_items (event_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.clip_playlist_items TO authenticated;
GRANT ALL ON public.clip_playlist_items TO service_role;

ALTER TABLE public.clip_playlist_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage their playlist items"
ON public.clip_playlist_items FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.clip_playlists p WHERE p.id = playlist_id AND p.created_by = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.clip_playlists p WHERE p.id = playlist_id AND p.created_by = auth.uid()));

CREATE POLICY "Staff read shared playlist items"
ON public.clip_playlist_items FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.clip_playlists p
  WHERE p.id = playlist_id AND p.is_shared AND NOT public.is_player(auth.uid())
));

CREATE TABLE public.clip_exports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  playlist_id uuid REFERENCES public.clip_playlists(id) ON DELETE SET NULL,
  name text NOT NULL,
  clip_count integer NOT NULL DEFAULT 0,
  ok_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  size_bytes bigint,
  status text NOT NULL DEFAULT 'completed',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX clip_exports_owner_idx ON public.clip_exports (created_by, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.clip_exports TO authenticated;
GRANT ALL ON public.clip_exports TO service_role;

ALTER TABLE public.clip_exports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage their exports"
ON public.clip_exports FOR ALL TO authenticated
USING (created_by = auth.uid())
WITH CHECK (created_by = auth.uid());

CREATE TRIGGER clip_playlists_touch
BEFORE UPDATE ON public.clip_playlists
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
