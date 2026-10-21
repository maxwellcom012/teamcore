CREATE TABLE public.team_analysis_revisions (scope_id text PRIMARY KEY, revision bigint NOT NULL DEFAULT 0);
GRANT ALL ON public.team_analysis_revisions TO service_role;
ALTER TABLE public.team_analysis_revisions ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.team_analysis_cache (cache_key text PRIMARY KEY, match_ids uuid[] NOT NULL, source_revision text NOT NULL, payload jsonb, claim_token uuid, lease_until timestamptz, built_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.team_analysis_cache TO service_role;
ALTER TABLE public.team_analysis_cache ENABLE ROW LEVEL SECURITY;
CREATE INDEX team_analysis_cache_built_at_idx ON public.team_analysis_cache(built_at);
CREATE OR REPLACE FUNCTION public.touch_team_analysis_revision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE old_id text; new_id text;
BEGIN
 IF TG_TABLE_NAME='players' THEN
 INSERT INTO public.team_analysis_revisions(scope_id,revision) VALUES('roster',1) ON CONFLICT(scope_id) DO UPDATE SET revision=team_analysis_revisions.revision+1;
 ELSE
 IF TG_OP IN ('UPDATE','DELETE') THEN old_id:=CASE WHEN TG_TABLE_NAME='matches' THEN OLD.id::text ELSE OLD.match_id::text END; END IF;
 IF TG_OP IN ('INSERT','UPDATE') THEN new_id:=CASE WHEN TG_TABLE_NAME='matches' THEN NEW.id::text ELSE NEW.match_id::text END; END IF;
 IF old_id IS NOT NULL THEN INSERT INTO public.team_analysis_revisions(scope_id,revision) VALUES(old_id,1) ON CONFLICT(scope_id) DO UPDATE SET revision=team_analysis_revisions.revision+1; END IF;
 IF new_id IS NOT NULL AND new_id IS DISTINCT FROM old_id THEN INSERT INTO public.team_analysis_revisions(scope_id,revision) VALUES(new_id,1) ON CONFLICT(scope_id) DO UPDATE SET revision=team_analysis_revisions.revision+1; END IF;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.touch_team_analysis_revision() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER team_analysis_events_revision AFTER INSERT OR UPDATE OR DELETE ON public.match_events FOR EACH ROW EXECUTE FUNCTION public.touch_team_analysis_revision();
CREATE TRIGGER team_analysis_matches_revision AFTER INSERT OR UPDATE OR DELETE ON public.matches FOR EACH ROW EXECUTE FUNCTION public.touch_team_analysis_revision();
CREATE TRIGGER team_analysis_participation_revision AFTER INSERT OR UPDATE OR DELETE ON public.match_participations FOR EACH ROW EXECUTE FUNCTION public.touch_team_analysis_revision();
CREATE TRIGGER team_analysis_roster_revision AFTER INSERT OR UPDATE OR DELETE ON public.players FOR EACH ROW EXECUTE FUNCTION public.touch_team_analysis_revision();
CREATE OR REPLACE FUNCTION public.team_analysis_source_revision(_ids uuid[]) RETURNS text LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT md5(coalesce((SELECT revision::text FROM public.team_analysis_revisions WHERE scope_id='roster'),'0')||':'||coalesce((SELECT string_agg(i::text||':'||coalesce(r.revision,0)::text,',' ORDER BY i) FROM (SELECT DISTINCT unnest(_ids) i) ids LEFT JOIN public.team_analysis_revisions r ON r.scope_id=i::text),''));
$$;
REVOKE ALL ON FUNCTION public.team_analysis_source_revision(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.team_analysis_source_revision(uuid[]) TO service_role;
CREATE OR REPLACE FUNCTION public.claim_team_analysis(_key text,_ids uuid[]) RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE rev text; row public.team_analysis_cache; token uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(_key,0));
 rev:=public.team_analysis_source_revision(_ids);
 SELECT * INTO row FROM public.team_analysis_cache WHERE cache_key=_key;
 IF FOUND AND row.source_revision=rev AND row.payload IS NOT NULL THEN RETURN jsonb_build_object('state','ready','payload',row.payload,'revision',rev); END IF;
 IF FOUND AND row.source_revision=rev AND row.lease_until>now() THEN RETURN jsonb_build_object('state','busy','revision',rev); END IF;
 token:=gen_random_uuid();
 INSERT INTO public.team_analysis_cache(cache_key,match_ids,source_revision,claim_token,lease_until) VALUES(_key,_ids,rev,token,now()+interval '90 seconds') ON CONFLICT(cache_key) DO UPDATE SET match_ids=_ids,source_revision=rev,payload=NULL,claim_token=token,lease_until=now()+interval '90 seconds',built_at=now();
 RETURN jsonb_build_object('state','claimed','token',token,'revision',rev);
END $$;
REVOKE ALL ON FUNCTION public.claim_team_analysis(text,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_team_analysis(text,uuid[]) TO service_role;
CREATE OR REPLACE FUNCTION public.commit_team_analysis(_key text,_token uuid,_revision text,_payload jsonb) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE row public.team_analysis_cache;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(_key,0));
 SELECT * INTO row FROM public.team_analysis_cache WHERE cache_key=_key;
 IF NOT FOUND OR row.claim_token IS DISTINCT FROM _token OR row.source_revision IS DISTINCT FROM _revision OR public.team_analysis_source_revision(row.match_ids) IS DISTINCT FROM _revision THEN RETURN false; END IF;
 UPDATE public.team_analysis_cache SET payload=_payload,claim_token=NULL,lease_until=NULL,built_at=now() WHERE cache_key=_key;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.commit_team_analysis(text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.commit_team_analysis(text,uuid,text,jsonb) TO service_role;
COMMENT ON TABLE public.team_analysis_cache IS 'Server-only canonical computed analysis, revision checked on every read; never exposed directly to application accounts.';