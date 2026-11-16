CREATE OR REPLACE FUNCTION public.daily_plan_published(_plan uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
  SELECT EXISTS (SELECT 1 FROM public.daily_plans WHERE id=_plan AND status='published');
$function$;
REVOKE ALL ON FUNCTION public.daily_plan_published(uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.daily_plan_published(uuid) TO authenticated;
DROP POLICY "read daily plan recipients" ON public.daily_plan_recipients;
CREATE POLICY "read daily plan recipients" ON public.daily_plan_recipients FOR SELECT TO authenticated USING (
  public.account_operational(company_id) AND (
    public.has_company_role(company_id,ARRAY['owner','admin']) OR
    (user_id=auth.uid() AND public.daily_plan_published(plan_id))
  )
);
