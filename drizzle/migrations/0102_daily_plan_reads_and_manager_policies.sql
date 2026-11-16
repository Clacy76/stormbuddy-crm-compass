CREATE TABLE public.daily_plan_reads (
  plan_id uuid NOT NULL REFERENCES public.daily_plans(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id,user_id)
);
GRANT SELECT,INSERT,UPDATE ON public.daily_plan_reads TO authenticated;
GRANT ALL ON public.daily_plan_reads TO service_role;
ALTER TABLE public.daily_plan_reads ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.daily_team_manager(_company uuid,_team uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
  SELECT public.has_company_role(_company,ARRAY['sales_manager','pm']) AND EXISTS (SELECT 1 FROM public.teams WHERE id=_team AND company_id=_company AND manager_id=auth.uid());
$function$;
CREATE OR REPLACE FUNCTION public.daily_plan_manager(_plan uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
  SELECT EXISTS (SELECT 1 FROM public.daily_plans p JOIN public.teams t ON t.id=p.team_id AND t.company_id=p.company_id WHERE p.id=_plan AND p.created_by=auth.uid() AND t.manager_id=auth.uid() AND public.has_company_role(p.company_id,ARRAY['sales_manager','pm']));
$function$;
REVOKE ALL ON FUNCTION public.daily_team_manager(uuid,uuid) FROM public,anon;
REVOKE ALL ON FUNCTION public.daily_plan_manager(uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.daily_team_manager(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.daily_plan_manager(uuid) TO authenticated;

CREATE POLICY "read daily plan read state" ON public.daily_plan_reads FOR SELECT TO authenticated USING (
  public.account_operational(company_id) AND (public.has_company_role(company_id,ARRAY['owner','admin']) OR public.daily_plan_manager(plan_id) OR (user_id=auth.uid() AND public.daily_plan_published(plan_id)))
);
CREATE POLICY "mark own daily plan read" ON public.daily_plan_reads FOR INSERT TO authenticated WITH CHECK (
  user_id=auth.uid() AND public.account_operational(company_id) AND EXISTS (SELECT 1 FROM public.daily_plans p JOIN public.daily_plan_recipients r ON r.plan_id=p.id AND r.user_id=auth.uid() WHERE p.id=daily_plan_reads.plan_id AND p.company_id=daily_plan_reads.company_id AND p.status='published')
);
CREATE POLICY "update own daily plan read state" ON public.daily_plan_reads FOR UPDATE TO authenticated USING (
  user_id=auth.uid() AND public.account_operational(company_id) AND EXISTS (SELECT 1 FROM public.daily_plans p JOIN public.daily_plan_recipients r ON r.plan_id=p.id AND r.user_id=auth.uid() WHERE p.id=daily_plan_reads.plan_id AND p.company_id=daily_plan_reads.company_id AND p.status='published')
) WITH CHECK (
  user_id=auth.uid() AND public.account_operational(company_id) AND EXISTS (SELECT 1 FROM public.daily_plans p JOIN public.daily_plan_recipients r ON r.plan_id=p.id AND r.user_id=auth.uid() WHERE p.id=daily_plan_reads.plan_id AND p.company_id=daily_plan_reads.company_id AND p.status='published')
);
DROP POLICY "read assigned daily plans" ON public.daily_plans;
CREATE POLICY "read assigned daily plans" ON public.daily_plans FOR SELECT TO authenticated USING (
  public.account_operational(company_id) AND (public.has_company_role(company_id,ARRAY['owner','admin']) OR (created_by=auth.uid() AND public.daily_team_manager(company_id,team_id)) OR (status='published' AND EXISTS (SELECT 1 FROM public.daily_plan_recipients r WHERE r.plan_id=id AND r.user_id=auth.uid())))
);
DROP POLICY "read daily plan recipients" ON public.daily_plan_recipients;
CREATE POLICY "read daily plan recipients" ON public.daily_plan_recipients FOR SELECT TO authenticated USING (
  public.account_operational(company_id) AND (public.has_company_role(company_id,ARRAY['owner','admin']) OR public.daily_plan_manager(plan_id) OR (user_id=auth.uid() AND public.daily_plan_published(plan_id)))
);
DROP POLICY "read daily plan acknowledgements" ON public.daily_plan_acknowledgements;
CREATE POLICY "read daily plan acknowledgements" ON public.daily_plan_acknowledgements FOR SELECT TO authenticated USING (
  public.account_operational(company_id) AND (public.has_company_role(company_id,ARRAY['owner','admin']) OR public.daily_plan_manager(plan_id) OR (user_id=auth.uid() AND public.daily_plan_published(plan_id)))
);
