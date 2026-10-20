ALTER TABLE public.communication_dispatches ADD COLUMN payload_fingerprint text;
CREATE OR REPLACE FUNCTION public.create_communication_dispatch(_request_key uuid,_recipients uuid[],_title text,_message text,_priority text,_action_url text,_audience jsonb,_push boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE did uuid; sender text; recipients uuid[]; fingerprint text; existing public.communication_dispatches; mode text; val text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_permission(auth.uid(),'notifications.manage') THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF _request_key IS NULL OR _title IS NULL OR _message IS NULL OR _priority IS NULL OR _push IS NULL OR length(trim(_title)) NOT BETWEEN 1 AND 160 OR length(trim(_message)) NOT BETWEEN 1 AND 5000 OR _priority NOT IN ('standard','urgent') THEN RAISE EXCEPTION 'Invalid alert'; END IF;
 IF _action_url IS NOT NULL AND (_action_url !~ '^/(notifications|video-library|matches|wellness/today|training-load|my-correctives)(/|\?|$)' OR _action_url !~ '^/[A-Za-z0-9/_?=&.%-]*$' OR _action_url ~* '%(5c|2f|00)' OR _action_url LIKE '%..%') THEN RAISE EXCEPTION 'Invalid action link'; END IF;
 mode:=_audience->>'mode'; val:=coalesce(_audience->>'value','');
 IF mode IS NULL OR mode NOT IN ('individual','players','staff','all','position','role','match') THEN RAISE EXCEPTION 'Invalid audience'; END IF;
 IF mode IN ('position','role','match') AND val='' THEN RAISE EXCEPTION 'Choose an audience group'; END IF;
 IF mode='position' AND val NOT IN ('Goalkeepers','Defenders','Midfielders','Attackers') THEN RAISE EXCEPTION 'Invalid position group'; END IF;
 IF mode='role' AND NOT EXISTS(SELECT 1 FROM public.roles WHERE key=val) THEN RAISE EXCEPTION 'Invalid role'; END IF;
 IF mode='match' AND (NOT public.has_permission(auth.uid(),'match_analysis.view') OR NOT public.is_module_active('match_analysis') OR NOT EXISTS(SELECT 1 FROM public.matches WHERE id::text=val AND deleted_at IS NULL)) THEN RAISE EXCEPTION 'Match access denied'; END IF;
 SELECT array_agg(DISTINCT r ORDER BY r) INTO recipients FROM unnest(_recipients) r;
 IF coalesce(cardinality(recipients),0) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Select 1 to 1000 recipients'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(recipients) r WHERE r IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=r AND p.status='active') OR EXISTS(SELECT 1 FROM public.players pl WHERE pl.profile_id=r AND pl.deleted_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.players ap WHERE ap.profile_id=r AND ap.deleted_at IS NULL))) THEN RAISE EXCEPTION 'Recipient is unavailable'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(recipients) r WHERE
  (mode='players' AND NOT EXISTS(SELECT 1 FROM public.players p WHERE p.profile_id=r AND p.deleted_at IS NULL)) OR
  (mode='staff' AND EXISTS(SELECT 1 FROM public.players p WHERE p.profile_id=r)) OR
  (mode='role' AND NOT EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles ro ON ro.id=ur.role_id WHERE ur.user_id=r AND ro.key=val)) OR
  (mode='match' AND NOT EXISTS(SELECT 1 FROM public.players p JOIN public.match_squads ms ON ms.player_id=p.id WHERE p.profile_id=r AND p.deleted_at IS NULL AND ms.deleted_at IS NULL AND ms.match_id::text=val)) OR
  (mode='position' AND NOT EXISTS(SELECT 1 FROM public.players p CROSS JOIN LATERAL unnest(ARRAY[p.primary_position::text,p.secondary_position::text]) pos WHERE p.profile_id=r AND p.deleted_at IS NULL AND CASE WHEN pos='GK' THEN 'Goalkeepers' WHEN pos IN ('CB','LB','RB','LWB','RWB') THEN 'Defenders' WHEN pos IN ('CDM','CM','CAM','LM','RM') THEN 'Midfielders' WHEN pos IN ('LW','RW','CF','ST','SS') THEN 'Attackers' ELSE NULL END=val))) THEN RAISE EXCEPTION 'Recipients do not match the audience'; END IF;
 fingerprint:=md5(jsonb_build_object('recipients',recipients,'title',trim(_title),'message',trim(_message),'priority',_priority,'link',_action_url,'audience',_audience,'push',_push)::text);
 PERFORM pg_advisory_xact_lock(hashtextextended(_request_key::text,0));
 SELECT * INTO existing FROM public.communication_dispatches WHERE request_key=_request_key;
 IF FOUND THEN
  IF existing.sender_user_id<>auth.uid() THEN RAISE EXCEPTION 'Request belongs to another sender'; END IF;
  IF existing.payload_fingerprint IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'This request key has already been used for a different alert'; END IF;
  RETURN existing.id;
 END IF;
 SELECT coalesce(display_name,full_name,'Club staff') INTO sender FROM public.profiles WHERE id=auth.uid();
 INSERT INTO public.communication_dispatches(request_key,sender_user_id,sender_name,title,audience,priority,push_requested,push_state,payload_fingerprint) VALUES(_request_key,auth.uid(),coalesce(sender,'Club staff'),trim(_title),_audience,_priority,_push,CASE WHEN _push THEN 'pending' ELSE 'not_requested' END,fingerprint) RETURNING id INTO did;
 INSERT INTO public.notifications(recipient_user_id,type,channel,title,message,status,sent_at,priority,action_url,sender_name,dispatch_id,related_type) SELECT r,'custom','inapp',trim(_title),trim(_message),'sent',now(),_priority,_action_url,coalesce(sender,'Club staff'),did,'communication' FROM unnest(recipients) r;
 RETURN did;
END $$;
REVOKE ALL ON FUNCTION public.create_communication_dispatch(uuid,uuid[],text,text,text,text,jsonb,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_communication_dispatch(uuid,uuid[],text,text,text,text,jsonb,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.guard_notification_recipient_update() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.has_permission(auth.uid(),'notifications.manage') THEN
  IF (to_jsonb(NEW) - ARRAY['opened_at','status','acknowledged_at','archived_at','is_starred','updated_at']) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['opened_at','status','acknowledged_at','archived_at','is_starred','updated_at']) THEN RAISE EXCEPTION 'Notification content is read only'; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'opened' THEN RAISE EXCEPTION 'Invalid recipient status'; END IF;
 END IF;
 IF NEW.acknowledged_at IS DISTINCT FROM OLD.acknowledged_at THEN
  IF OLD.acknowledged_at IS NOT NULL THEN NEW.acknowledged_at:=OLD.acknowledged_at;
  ELSIF auth.uid() IS NOT NULL AND auth.uid()<>OLD.recipient_user_id THEN RAISE EXCEPTION 'Only recipient can acknowledge';
  ELSE NEW.acknowledged_at:=now(); END IF;
 END IF;
 IF NEW.opened_at IS DISTINCT FROM OLD.opened_at AND auth.uid() IS NOT NULL THEN
  IF auth.uid()<>OLD.recipient_user_id THEN RAISE EXCEPTION 'Only recipient can record open receipt'; END IF;
  NEW.opened_at:=coalesce(OLD.opened_at,now());
 END IF;
 IF NEW.priority='urgent' AND NEW.acknowledged_at IS NULL AND NEW.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Acknowledge urgent alert before archiving'; END IF;
 RETURN NEW;
END $$;