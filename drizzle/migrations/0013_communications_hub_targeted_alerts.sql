CREATE TABLE public.communication_dispatches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_key uuid NOT NULL UNIQUE,
 sender_user_id uuid NOT NULL, sender_name text NOT NULL, title text NOT NULL,
 audience jsonb NOT NULL DEFAULT '{}'::jsonb, priority text NOT NULL DEFAULT 'standard' CHECK(priority IN ('standard','urgent')),
 push_requested boolean NOT NULL DEFAULT false, push_state text NOT NULL DEFAULT 'not_requested',
 push_sent integer NOT NULL DEFAULT 0, push_failed integer NOT NULL DEFAULT 0, push_devices integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.communication_dispatches TO authenticated;
GRANT ALL ON public.communication_dispatches TO service_role;
ALTER TABLE public.communication_dispatches ENABLE ROW LEVEL SECURITY;
CREATE POLICY communication_dispatches_read ON public.communication_dispatches FOR SELECT TO authenticated USING(public.has_permission(auth.uid(),'notifications.view') OR public.has_permission(auth.uid(),'notifications.manage'));
ALTER TABLE public.notifications ADD COLUMN priority text NOT NULL DEFAULT 'standard' CHECK(priority IN ('standard','urgent')),
 ADD COLUMN acknowledged_at timestamptz, ADD COLUMN archived_at timestamptz,
 ADD COLUMN is_starred boolean NOT NULL DEFAULT false, ADD COLUMN action_url text,
 ADD COLUMN sender_name text, ADD COLUMN dispatch_id uuid REFERENCES public.communication_dispatches(id);
CREATE UNIQUE INDEX notifications_dispatch_recipient ON public.notifications(dispatch_id,recipient_user_id) WHERE dispatch_id IS NOT NULL;
CREATE INDEX notifications_urgent_pending ON public.notifications(recipient_user_id,created_at) WHERE priority='urgent' AND acknowledged_at IS NULL;
CREATE POLICY templates_staff_read ON public.notification_templates FOR SELECT TO authenticated USING(public.has_permission(auth.uid(),'notifications.view'));
CREATE OR REPLACE FUNCTION public.guard_notification_recipient_update() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.has_permission(auth.uid(),'notifications.manage') THEN
  IF (to_jsonb(NEW) - ARRAY['opened_at','status','acknowledged_at','archived_at','is_starred','updated_at']) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['opened_at','status','acknowledged_at','archived_at','is_starred','updated_at']) THEN RAISE EXCEPTION 'Notification content is read only'; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'opened' THEN RAISE EXCEPTION 'Invalid recipient status'; END IF;
 END IF;
 IF NEW.priority='urgent' AND NEW.acknowledged_at IS NULL AND NEW.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Acknowledge urgent alert before archiving'; END IF;
 IF OLD.acknowledged_at IS NOT NULL THEN NEW.acknowledged_at := OLD.acknowledged_at; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER notification_recipient_guard BEFORE UPDATE ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.guard_notification_recipient_update();
CREATE OR REPLACE FUNCTION public.create_communication_dispatch(_request_key uuid,_recipients uuid[],_title text,_message text,_priority text,_action_url text,_audience jsonb,_push boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE did uuid; sender text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_permission(auth.uid(),'notifications.manage') THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF length(trim(_title)) NOT BETWEEN 1 AND 160 OR length(trim(_message)) NOT BETWEEN 1 AND 5000 OR _priority NOT IN ('standard','urgent') THEN RAISE EXCEPTION 'Invalid alert'; END IF;
 IF _action_url IS NOT NULL AND (_action_url !~ '^/[A-Za-z0-9/_?=&.%-]*$' OR _action_url LIKE '//%' OR _action_url LIKE '%\\%') THEN RAISE EXCEPTION 'Invalid action link'; END IF;
 IF coalesce(cardinality(_recipients),0) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Select 1 to 1000 recipients'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(_recipients) r WHERE NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=r AND p.status='active') OR EXISTS(SELECT 1 FROM public.players pl WHERE pl.profile_id=r AND pl.deleted_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.players active_pl WHERE active_pl.profile_id=r AND active_pl.deleted_at IS NULL))) THEN RAISE EXCEPTION 'Recipient is unavailable'; END IF;
 SELECT id INTO did FROM public.communication_dispatches WHERE request_key=_request_key AND sender_user_id=auth.uid();
 IF did IS NOT NULL THEN RETURN did; END IF;
 SELECT coalesce(display_name,full_name,'Club staff') INTO sender FROM public.profiles WHERE id=auth.uid();
 INSERT INTO public.communication_dispatches(request_key,sender_user_id,sender_name,title,audience,priority,push_requested,push_state) VALUES(_request_key,auth.uid(),coalesce(sender,'Club staff'),trim(_title),_audience,_priority,_push,CASE WHEN _push THEN 'pending' ELSE 'not_requested' END) ON CONFLICT(request_key) DO NOTHING RETURNING id INTO did;
 IF did IS NULL THEN SELECT id INTO did FROM public.communication_dispatches WHERE request_key=_request_key AND sender_user_id=auth.uid(); IF did IS NULL THEN RAISE EXCEPTION 'Request belongs to another sender'; END IF; RETURN did; END IF;
 INSERT INTO public.notifications(recipient_user_id,type,channel,title,message,status,sent_at,priority,action_url,sender_name,dispatch_id,related_type) SELECT DISTINCT r,'custom','inapp',trim(_title),trim(_message),'sent',now(),_priority,_action_url,coalesce(sender,'Club staff'),did,'communication' FROM unnest(_recipients) r;
 RETURN did;
END $$;
REVOKE ALL ON FUNCTION public.create_communication_dispatch(uuid,uuid[],text,text,text,text,jsonb,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_communication_dispatch(uuid,uuid[],text,text,text,text,jsonb,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.update_my_notification(_id uuid,_action text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n public.notifications;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT * INTO n FROM public.notifications WHERE id=_id AND recipient_user_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Notification not found'; END IF;
 IF _action='read' THEN UPDATE public.notifications SET opened_at=coalesce(opened_at,now()),status='opened' WHERE id=n.id;
 ELSIF _action='acknowledge' THEN UPDATE public.notifications SET acknowledged_at=coalesce(acknowledged_at,now()),opened_at=coalesce(opened_at,now()),status='opened' WHERE id=n.id;
 ELSIF _action='star' THEN UPDATE public.notifications SET is_starred=NOT is_starred WHERE id=n.id;
 ELSIF _action='archive' THEN IF n.priority='urgent' AND n.acknowledged_at IS NULL THEN RAISE EXCEPTION 'Acknowledge urgent alert before archiving'; END IF; UPDATE public.notifications SET archived_at=now() WHERE id=n.id;
 ELSIF _action='restore' THEN UPDATE public.notifications SET archived_at=NULL WHERE id=n.id;
 ELSE RAISE EXCEPTION 'Invalid action'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.update_my_notification(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_my_notification(uuid,text) TO authenticated;