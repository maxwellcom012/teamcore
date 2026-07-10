CREATE OR REPLACE FUNCTION public.log_audit_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_action public.audit_action;
  v_entity_id UUID;
  v_before JSONB;
  v_after  JSONB;
  v_diff   JSONB;
  v_key    TEXT;
  v_old_val JSONB;
  v_new_val JSONB;
  v_diff_keys TEXT[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'create';
    v_before := NULL;
    v_after  := to_jsonb(NEW);
    v_entity_id := (v_after->>'id')::UUID;
  ELSIF TG_OP = 'UPDATE' THEN
    v_before := to_jsonb(OLD);
    v_after  := to_jsonb(NEW);
    v_entity_id := (v_after->>'id')::UUID;

    IF (v_before ? 'deleted_at')
       AND (v_before->>'deleted_at') IS NULL
       AND (v_after->>'deleted_at')  IS NOT NULL THEN
      v_action := 'delete';
    ELSIF (v_before ? 'deleted_at')
       AND (v_before->>'deleted_at') IS NOT NULL
       AND (v_after->>'deleted_at')  IS NULL THEN
      v_action := 'restore';
    ELSE
      v_action := 'update';
    END IF;

    v_diff := '{}'::jsonb;
    FOR v_key IN SELECT jsonb_object_keys(v_after) LOOP
      v_old_val := v_before -> v_key;
      v_new_val := v_after  -> v_key;
      IF v_old_val IS DISTINCT FROM v_new_val THEN
        v_diff := v_diff || jsonb_build_object(v_key, jsonb_build_object('before', v_old_val, 'after', v_new_val));
      END IF;
    END LOOP;

    -- Skip pure updated_at churn
    SELECT array_agg(k) INTO v_diff_keys FROM jsonb_object_keys(v_diff) AS k;
    IF v_diff = '{}'::jsonb OR (array_length(v_diff_keys, 1) = 1 AND v_diff_keys[1] = 'updated_at') THEN
      RETURN NULL;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    v_action := 'delete';
    v_before := to_jsonb(OLD);
    v_after  := NULL;
    v_entity_id := (v_before->>'id')::UUID;
  END IF;

  INSERT INTO public.audit_logs (
    entity_type, entity_id, action, actor_id, before_data, after_data, diff
  ) VALUES (
    TG_TABLE_NAME, v_entity_id, v_action, auth.uid(), v_before, v_after, v_diff
  );

  RETURN NULL;
END;
$function$;