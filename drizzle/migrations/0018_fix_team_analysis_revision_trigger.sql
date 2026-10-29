CREATE OR REPLACE FUNCTION public.touch_team_analysis_revision()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE old_id text; new_id text;
BEGIN
 IF TG_TABLE_NAME='players' THEN
  INSERT INTO public.team_analysis_revisions(scope_id,revision) VALUES('roster',1) ON CONFLICT(scope_id) DO UPDATE SET revision=team_analysis_revisions.revision+1;
 ELSE
  IF TG_OP IN ('UPDATE','DELETE') THEN
   old_id := CASE WHEN TG_TABLE_NAME='matches' THEN to_jsonb(OLD)->>'id' ELSE to_jsonb(OLD)->>'match_id' END;
  END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN
   new_id := CASE WHEN TG_TABLE_NAME='matches' THEN to_jsonb(NEW)->>'id' ELSE to_jsonb(NEW)->>'match_id' END;
  END IF;
  IF old_id IS NOT NULL THEN INSERT INTO public.team_analysis_revisions(scope_id,revision) VALUES(old_id,1) ON CONFLICT(scope_id) DO UPDATE SET revision=team_analysis_revisions.revision+1; END IF;
  IF new_id IS NOT NULL AND new_id IS DISTINCT FROM old_id THEN INSERT INTO public.team_analysis_revisions(scope_id,revision) VALUES(new_id,1) ON CONFLICT(scope_id) DO UPDATE SET revision=team_analysis_revisions.revision+1; END IF;
 END IF;
 RETURN NULL;
END $function$;