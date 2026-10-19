CREATE OR REPLACE FUNCTION public.users_directory(_filters jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; page_no int := greatest(1,least(100000,coalesce((_filters->>'page')::int,1))); size_no int := coalesce((_filters->>'pageSize')::int,25);
BEGIN
IF NOT public.has_permission(auth.uid(),'users.view') THEN RAISE EXCEPTION 'Forbidden'; END IF;
IF size_no NOT IN (10,25,50) THEN size_no:=25; END IF;
WITH directory AS (
 SELECT p.id,p.email,p.full_name,p.display_name,p.avatar_url,p.status,p.last_login_at,p.created_at,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'key',r.key,'name',r.name) ORDER BY r.name) FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=p.id),'[]'::jsonb) roles,
 CASE WHEN EXISTS(SELECT 1 FROM public.players pl WHERE pl.profile_id=p.id AND pl.deleted_at IS NULL) THEN 'active' WHEN EXISTS(SELECT 1 FROM public.players pl WHERE pl.profile_id=p.id) THEN 'archived' ELSE 'none' END player_link,
 (SELECT jsonb_build_object('jersey_number',pl.jersey_number,'position',pl.primary_position) FROM public.players pl WHERE pl.profile_id=p.id ORDER BY pl.deleted_at NULLS FIRST,pl.created_at DESC LIMIT 1) player
 FROM public.profiles p
), filtered AS (
 SELECT * FROM directory d WHERE
 (coalesce(_filters->>'status','all')='all' OR d.status::text=_filters->>'status')
 AND (coalesce(_filters->>'q','')='' OR concat_ws(' ',d.email,d.full_name,d.display_name) ILIKE '%'||(_filters->>'q')||'%')
 AND (coalesce(_filters->>'role','all')='all' OR EXISTS(SELECT 1 FROM jsonb_array_elements(d.roles) r WHERE r->>'key'=_filters->>'role'))
 AND CASE coalesce(_filters->>'accountType','all') WHEN 'staff' THEN d.player_link='none' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d.roles) r WHERE r->>'key'='player') WHEN 'players' THEN d.player_link<>'none' OR EXISTS(SELECT 1 FROM jsonb_array_elements(d.roles) r WHERE r->>'key'='player') WHEN 'pending' THEN d.status='invited' WHEN 'archived' THEN d.status IN ('suspended','archived') ELSE true END
), totals AS (SELECT count(*)::int n FROM filtered), paged AS (
 SELECT * FROM filtered ORDER BY
 CASE WHEN _filters->>'sort'='name' THEN lower(coalesce(display_name,full_name,email,'')) END ASC,
 CASE WHEN _filters->>'sort'='last_login' THEN last_login_at END DESC NULLS LAST,created_at DESC,id
 LIMIT size_no OFFSET (least(page_no,greatest(1,(SELECT ceil(n::numeric/size_no)::int FROM totals)))-1)*size_no
)
SELECT jsonb_build_object('rows',coalesce((SELECT jsonb_agg(to_jsonb(paged)) FROM paged),'[]'::jsonb),'totalCount',(SELECT n FROM totals),'totalPages',greatest(1,(SELECT ceil(n::numeric/size_no)::int FROM totals)),'page',least(page_no,greatest(1,(SELECT ceil(n::numeric/size_no)::int FROM totals))),'pageSize',size_no,'summary',jsonb_build_object('total',(SELECT count(*) FROM directory),'staff',(SELECT count(*) FROM directory d WHERE player_link='none' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d.roles) r WHERE r->>'key'='player')),'players',(SELECT count(*) FROM directory d WHERE player_link<>'none' OR EXISTS(SELECT 1 FROM jsonb_array_elements(d.roles) r WHERE r->>'key'='player')),'pending',(SELECT count(*) FROM directory WHERE status='invited'),'archived',(SELECT count(*) FROM directory WHERE status IN ('suspended','archived')))) INTO result;
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.users_directory(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.users_directory(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.user_account_dependencies(_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE col record; found_count bigint; result jsonb:='[]'::jsonb;
BEGIN
IF NOT public.has_permission(auth.uid(),'users.manage') THEN RAISE EXCEPTION 'Forbidden'; END IF;
FOR col IN SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND udt_name='uuid' AND table_name NOT IN ('profiles','user_roles','push_subscriptions') AND (column_name IN ('user_id','profile_id','recipient_id','assigned_to') OR column_name LIKE '%\_by' ESCAPE '\') LOOP
EXECUTE format('SELECT count(*) FROM public.%I WHERE %I=$1',col.table_name,col.column_name) INTO found_count USING _id;
IF found_count>0 THEN result:=result||jsonb_build_array(jsonb_build_object('table',col.table_name,'column',col.column_name,'count',found_count)); END IF;
END LOOP;
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.user_account_dependencies(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.user_account_dependencies(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.protect_user_account_lifecycle() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE target_id uuid; removes_access boolean;
BEGIN
PERFORM pg_advisory_xact_lock(731919);
IF TG_TABLE_NAME='profiles' THEN target_id:=OLD.id; removes_access:=TG_OP='DELETE'; IF TG_OP='UPDATE' THEN removes_access:=NEW.status IN ('suspended','archived') AND NEW.status IS DISTINCT FROM OLD.status; END IF;
ELSE target_id:=OLD.user_id; removes_access:=TG_OP='DELETE'; IF TG_OP='UPDATE' THEN removes_access:=NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.role_id IS DISTINCT FROM OLD.role_id; END IF; END IF;
IF removes_access THEN
IF TG_TABLE_NAME='profiles' AND auth.uid()=target_id THEN RAISE EXCEPTION 'You cannot remove access to your own account.'; END IF;
IF EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id JOIN public.profiles p ON p.id=ur.user_id WHERE ur.user_id=target_id AND r.key='admin' AND p.status='active') AND NOT EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id JOIN public.profiles p ON p.id=ur.user_id WHERE ur.user_id<>target_id AND r.key='admin' AND p.status='active') THEN RAISE EXCEPTION 'Cannot remove the last active administrator.'; END IF;
END IF;
IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER protect_profile_lifecycle BEFORE UPDATE OF status OR DELETE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_user_account_lifecycle();
CREATE TRIGGER protect_user_role_lifecycle BEFORE UPDATE OR DELETE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.protect_user_account_lifecycle();