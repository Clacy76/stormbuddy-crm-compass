CREATE TABLE public.daily_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  created_by uuid NOT NULL, updated_by uuid NOT NULL, status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  title text NOT NULL, plan_date date NOT NULL, start_time time NOT NULL, end_time time NOT NULL, timezone text NOT NULL,
  meeting_location text NOT NULL, target_area text NOT NULL, target_lat double precision, target_lng double precision,
  instructions text NOT NULL, checklist jsonb NOT NULL DEFAULT '[]'::jsonb, materials jsonb NOT NULL DEFAULT '[]'::jsonb,
  audience_type text NOT NULL CHECK (audience_type IN ('company','team','members')), team_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time), CHECK (target_lat IS NULL OR target_lat BETWEEN -90 AND 90), CHECK (target_lng IS NULL OR target_lng BETWEEN -180 AND 180)
);
GRANT SELECT ON public.daily_plans TO authenticated;
GRANT ALL ON public.daily_plans TO service_role;
ALTER TABLE public.daily_plans ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.daily_plan_recipients (
  plan_id uuid NOT NULL REFERENCES public.daily_plans(id) ON DELETE CASCADE, company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (plan_id,user_id)
);
GRANT SELECT ON public.daily_plan_recipients TO authenticated;
GRANT ALL ON public.daily_plan_recipients TO service_role;
ALTER TABLE public.daily_plan_recipients ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.daily_plan_acknowledgements (
  plan_id uuid NOT NULL REFERENCES public.daily_plans(id) ON DELETE CASCADE, company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL, acknowledged_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (plan_id,user_id)
);
GRANT SELECT, INSERT ON public.daily_plan_acknowledgements TO authenticated;
GRANT ALL ON public.daily_plan_acknowledgements TO service_role;
ALTER TABLE public.daily_plan_acknowledgements ENABLE ROW LEVEL SECURITY;
CREATE INDEX daily_plan_recipients_user_idx ON public.daily_plan_recipients(company_id,user_id,plan_id);
CREATE INDEX daily_plans_company_date_idx ON public.daily_plans(company_id,plan_date,status);
CREATE POLICY "read assigned daily plans" ON public.daily_plans FOR SELECT TO authenticated USING (
  public.account_operational(company_id) AND (public.has_company_role(company_id,ARRAY['owner','admin']) OR
  (status='published' AND EXISTS (SELECT 1 FROM public.daily_plan_recipients r WHERE r.plan_id=id AND r.user_id=auth.uid()))));
CREATE POLICY "read daily plan recipients" ON public.daily_plan_recipients FOR SELECT TO authenticated USING (
  public.account_operational(company_id) AND (public.has_company_role(company_id,ARRAY['owner','admin']) OR
  (user_id=auth.uid() AND EXISTS (SELECT 1 FROM public.daily_plans p WHERE p.id=plan_id AND p.status='published'))));
CREATE POLICY "read daily plan acknowledgements" ON public.daily_plan_acknowledgements FOR SELECT TO authenticated USING (
  public.account_operational(company_id) AND (public.has_company_role(company_id,ARRAY['owner','admin']) OR
  (user_id=auth.uid() AND EXISTS (SELECT 1 FROM public.daily_plans p WHERE p.id=plan_id AND p.status='published'))));
CREATE POLICY "acknowledge own daily plan" ON public.daily_plan_acknowledgements FOR INSERT TO authenticated WITH CHECK (
  user_id=auth.uid() AND public.account_operational(company_id) AND EXISTS (
    SELECT 1 FROM public.daily_plans p JOIN public.daily_plan_recipients r ON r.plan_id=p.id AND r.user_id=auth.uid()
    WHERE p.id=daily_plan_acknowledgements.plan_id AND p.company_id=daily_plan_acknowledgements.company_id AND p.status='published'));

CREATE OR REPLACE FUNCTION public.save_daily_plan(_company uuid,_plan_id uuid,_payload jsonb) RETURNS public.daily_plans
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE
 v_existing public.daily_plans; v_plan public.daily_plans; v_status text:=coalesce(_payload->>'status','');
 v_title text:=coalesce(nullif(btrim(_payload->>'title'),''),'Daily team plan'); v_date date:=(_payload->>'plan_date')::date;
 v_start time:=(_payload->>'start_time')::time; v_end time:=(_payload->>'end_time')::time; v_timezone text:=coalesce(nullif(btrim(_payload->>'timezone'),''),'');
 v_meeting text:=coalesce(nullif(btrim(_payload->>'meeting_location'),''),''); v_target text:=coalesce(nullif(btrim(_payload->>'target_area'),''),'');
 v_lat double precision:=nullif(_payload->>'target_lat','')::double precision; v_lng double precision:=nullif(_payload->>'target_lng','')::double precision;
 v_instructions text:=coalesce(nullif(btrim(_payload->>'instructions'),''),''); v_checklist jsonb; v_materials jsonb;
 v_audience text:=coalesce(_payload->>'audience_type',''); v_team uuid:=nullif(_payload->>'team_id','')::uuid; v_user_ids uuid[]:='{}'; v_count integer; v_event text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 IF NOT public.account_operational(_company) THEN RAISE EXCEPTION 'This company account is not operational'; END IF;
 IF NOT public.has_company_role(_company,ARRAY['owner','admin']) THEN RAISE EXCEPTION 'Only a company owner or administrator can manage daily plans'; END IF;
 IF v_status NOT IN ('draft','published') THEN RAISE EXCEPTION 'Unknown plan status'; END IF;
 IF v_date IS NULL OR v_start IS NULL OR v_end IS NULL OR v_end<=v_start THEN RAISE EXCEPTION 'Enter a valid date and start/end time'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=v_timezone) THEN RAISE EXCEPTION 'Enter a valid timezone'; END IF;
 IF length(v_title)>120 OR v_meeting='' OR length(v_meeting)>300 OR v_target='' OR length(v_target)>300 OR v_instructions='' OR length(v_instructions)>8000 THEN RAISE EXCEPTION 'Complete the plan title, meeting place, target area and instructions'; END IF;
 IF (v_lat IS NOT NULL AND (v_lat NOT BETWEEN -90 AND 90 OR v_lng IS NULL OR v_lng NOT BETWEEN -180 AND 180)) OR (v_lng IS NOT NULL AND v_lat IS NULL) THEN RAISE EXCEPTION 'Invalid target coordinates'; END IF;
 IF v_audience NOT IN ('company','team','members') THEN RAISE EXCEPTION 'Choose a plan audience'; END IF;
 IF v_audience='team' THEN
  IF v_team IS NULL OR NOT EXISTS (SELECT 1 FROM public.teams WHERE id=v_team AND company_id=_company) THEN RAISE EXCEPTION 'Choose a team from this company'; END IF;
 ELSE v_team:=NULL; END IF;
 IF jsonb_typeof(coalesce(_payload->'checklist','[]'::jsonb))<>'array' OR jsonb_typeof(coalesce(_payload->'materials','[]'::jsonb))<>'array' OR jsonb_typeof(coalesce(_payload->'member_ids','[]'::jsonb))<>'array' THEN RAISE EXCEPTION 'Checklist, materials and recipients must be lists'; END IF;
 SELECT coalesce(jsonb_agg(btrim(value)),'[]'::jsonb) INTO v_checklist FROM jsonb_array_elements_text(coalesce(_payload->'checklist','[]'::jsonb)) WHERE btrim(value)<>'';
 SELECT coalesce(jsonb_agg(btrim(value)),'[]'::jsonb) INTO v_materials FROM jsonb_array_elements_text(coalesce(_payload->'materials','[]'::jsonb)) WHERE btrim(value)<>'';
 IF (SELECT count(*) FROM jsonb_array_elements_text(v_checklist))>40 OR (SELECT count(*) FROM jsonb_array_elements_text(v_materials))>40 OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(v_checklist) WHERE length(value)>300) OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(v_materials) WHERE length(value)>300) THEN RAISE EXCEPTION 'Keep checklist and materials to 40 items of 300 characters each'; END IF;
 SELECT coalesce(array_agg(DISTINCT value::uuid),'{}'::uuid[]) INTO v_user_ids FROM jsonb_array_elements_text(coalesce(_payload->'member_ids','[]'::jsonb));
 IF cardinality(v_user_ids)>500 THEN RAISE EXCEPTION 'Too many selected recipients'; END IF;
 IF v_audience='members' THEN
  IF cardinality(v_user_ids)=0 THEN RAISE EXCEPTION 'Select at least one company member'; END IF;
  SELECT count(*) INTO v_count FROM (SELECT unnest(v_user_ids) AS user_id) requested LEFT JOIN public.company_members cm ON cm.company_id=_company AND cm.user_id=requested.user_id WHERE cm.user_id IS NULL;
  IF v_count>0 THEN RAISE EXCEPTION 'Every recipient must belong to this company'; END IF;
 END IF;
 IF _plan_id IS NOT NULL THEN
  SELECT * INTO v_existing FROM public.daily_plans WHERE id=_plan_id AND company_id=_company FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Daily plan not found'; END IF;
 END IF;
 v_event:=CASE WHEN _plan_id IS NULL OR v_existing.status='draft' THEN 'published' ELSE 'updated' END;
 IF _plan_id IS NULL THEN
  INSERT INTO public.daily_plans (company_id,created_by,updated_by,status,title,plan_date,start_time,end_time,timezone,meeting_location,target_area,target_lat,target_lng,instructions,checklist,materials,audience_type,team_id)
  VALUES (_company,auth.uid(),auth.uid(),v_status,v_title,v_date,v_start,v_end,v_timezone,v_meeting,v_target,v_lat,v_lng,v_instructions,v_checklist,v_materials,v_audience,v_team) RETURNING * INTO v_plan;
 ELSE
  UPDATE public.daily_plans SET updated_by=auth.uid(),status=v_status,title=v_title,plan_date=v_date,start_time=v_start,end_time=v_end,timezone=v_timezone,meeting_location=v_meeting,target_area=v_target,target_lat=v_lat,target_lng=v_lng,instructions=v_instructions,checklist=v_checklist,materials=v_materials,audience_type=v_audience,team_id=v_team,updated_at=now() WHERE id=_plan_id RETURNING * INTO v_plan;
 END IF;
 DELETE FROM public.daily_plan_recipients r WHERE r.plan_id=v_plan.id AND NOT EXISTS (
  SELECT 1 FROM public.company_members cm LEFT JOIN public.team_members tm ON tm.company_id=cm.company_id AND tm.user_id=cm.user_id AND tm.team_id=v_team
  WHERE cm.company_id=_company AND cm.user_id=r.user_id AND ((v_status='published' AND v_audience='company') OR (v_status='published' AND v_audience='team' AND tm.user_id IS NOT NULL) OR (v_audience='members' AND cm.user_id=ANY(v_user_ids))));
 INSERT INTO public.daily_plan_recipients (plan_id,company_id,user_id)
 SELECT v_plan.id,_company,cm.user_id FROM public.company_members cm LEFT JOIN public.team_members tm ON tm.company_id=cm.company_id AND tm.user_id=cm.user_id AND tm.team_id=v_team
 WHERE cm.company_id=_company AND ((v_status='published' AND v_audience='company') OR (v_status='published' AND v_audience='team' AND tm.user_id IS NOT NULL) OR (v_audience='members' AND cm.user_id=ANY(v_user_ids)))
 ON CONFLICT (plan_id,user_id) DO NOTHING;
 IF v_status='published' AND NOT EXISTS (SELECT 1 FROM public.daily_plan_recipients WHERE plan_id=v_plan.id) THEN RAISE EXCEPTION 'This plan has no recipients'; END IF;
 INSERT INTO public.access_audit (company_id,actor,action,detail) VALUES (_company,auth.uid(),'daily_plan_'||v_event,jsonb_build_object('plan_id',v_plan.id,'status',v_status,'plan_date',v_plan.plan_date,'audience',v_audience)::text);
 IF v_status='published' THEN
  INSERT INTO public.app_notifications (company_id,recipient_id,kind,title,body,href,metadata)
  SELECT _company,r.user_id,'daily_plan_'||v_event,'Daily plan '||v_event,v_plan.title||' · '||to_char(v_plan.plan_date,'Mon DD, YYYY')||' · '||to_char(v_plan.start_time,'HH24:MI')||' '||v_plan.timezone||' · '||v_plan.meeting_location,'/dashboard/plan',jsonb_build_object('plan_id',v_plan.id,'event',v_event)
  FROM public.daily_plan_recipients r WHERE r.plan_id=v_plan.id AND r.user_id<>auth.uid();
 END IF;
 RETURN v_plan;
END $function$;
REVOKE INSERT,UPDATE,DELETE ON public.daily_plans FROM authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.daily_plan_recipients FROM authenticated;
REVOKE UPDATE,DELETE ON public.daily_plan_acknowledgements FROM authenticated;
REVOKE ALL ON FUNCTION public.save_daily_plan(uuid,uuid,jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.save_daily_plan(uuid,uuid,jsonb) TO authenticated;
