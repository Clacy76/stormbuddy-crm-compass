CREATE OR REPLACE FUNCTION public.can_record(_company uuid, _kind text, _write boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN _kind IN ('job_costs','thresholds','purchasing') THEN public.has_company_role(_company, ARRAY['owner','office','pm'])
    WHEN _kind IN ('schedule','customer_jobs') THEN
      CASE WHEN _write THEN public.has_company_role(_company, ARRAY['owner','office','pm']) ELSE public.is_member(_company) END
    WHEN _kind = 'campaigns' THEN
      CASE WHEN _write THEN public.has_company_role(_company, ARRAY['owner','office','pm']) ELSE public.is_member(_company) END
    WHEN _kind IN ('books','payroll') THEN public.has_company_role(_company, ARRAY['owner','office'])
    WHEN _kind = 'tasks' THEN
      CASE WHEN _write THEN public.has_company_role(_company, ARRAY['owner','office','pm','sales_manager','admin']) ELSE public.is_member(_company) END
    ELSE false
  END
$$;