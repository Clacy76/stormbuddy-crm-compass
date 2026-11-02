CREATE OR REPLACE FUNCTION public.can_record(_company uuid, _kind text, _write boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.has_perm(_company,
    CASE WHEN _kind IN ('job_costs','thresholds') THEN 'job_costs'
         WHEN _kind = 'purchasing' THEN 'purchasing'
         WHEN _kind IN ('schedule','customer_jobs') THEN 'schedule'
         WHEN _kind = 'campaigns' THEN 'campaigns'
         WHEN _kind = 'books' THEN 'accounting'
         WHEN _kind = 'payroll' THEN 'payroll'
         WHEN _kind = 'knock_lists' THEN 'leads'
         ELSE 'none' END,
    CASE WHEN _write THEN 'edit' ELSE 'view' END)
$function$;