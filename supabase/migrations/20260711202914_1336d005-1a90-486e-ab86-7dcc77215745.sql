
CREATE OR REPLACE FUNCTION public.recompute_corrective_assignment_progress()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  aid UUID;
  total INT;
  done INT;
  in_prog INT;
  pct NUMERIC(5,2);
  new_status public.corrective_assignment_status;
BEGIN
  aid := COALESCE(NEW.assignment_id, OLD.assignment_id);

  SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'completed'), COUNT(*) FILTER (WHERE status = 'in_progress')
    INTO total, done, in_prog
  FROM public.corrective_assignment_progress
  WHERE assignment_id = aid;

  IF total = 0 THEN pct := 0; ELSE pct := ROUND((done::numeric / total::numeric) * 100, 2); END IF;

  IF total > 0 AND done = total THEN new_status := 'completed';
  ELSIF done > 0 OR in_prog > 0 THEN new_status := 'in_progress';
  ELSE new_status := 'pending';
  END IF;

  UPDATE public.corrective_assignments
     SET completion_pct = pct,
         status = CASE WHEN status = 'cancelled' THEN status ELSE new_status END,
         updated_at = now()
   WHERE id = aid;

  RETURN NULL;
END;
$function$;

-- Backfill assignments whose completion_pct is stale due to the previous RLS blockage.
UPDATE public.corrective_assignments a
SET completion_pct = sub.pct,
    status = CASE
      WHEN a.status = 'cancelled' THEN a.status
      WHEN sub.total > 0 AND sub.done = sub.total THEN 'completed'::public.corrective_assignment_status
      WHEN sub.done > 0 OR sub.in_prog > 0 THEN 'in_progress'::public.corrective_assignment_status
      ELSE 'pending'::public.corrective_assignment_status
    END,
    updated_at = now()
FROM (
  SELECT assignment_id,
         COUNT(*) AS total,
         COUNT(*) FILTER (WHERE status = 'completed') AS done,
         COUNT(*) FILTER (WHERE status = 'in_progress') AS in_prog,
         CASE WHEN COUNT(*) = 0 THEN 0
              ELSE ROUND((COUNT(*) FILTER (WHERE status = 'completed')::numeric / COUNT(*)::numeric) * 100, 2)
         END AS pct
  FROM public.corrective_assignment_progress
  GROUP BY assignment_id
) sub
WHERE a.id = sub.assignment_id
  AND (a.completion_pct IS DISTINCT FROM sub.pct);
