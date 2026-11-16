ALTER TABLE public.daily_plans
  ADD COLUMN series_id uuid,
  ADD COLUMN week_start date,
  ADD COLUMN territory jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN goals jsonb NOT NULL DEFAULT '{}'::jsonb;
COMMENT ON COLUMN public.daily_plans.territory IS 'Selected Storm Intelligence/canvassing territory with source and source-date provenance; never a damage assertion.';
COMMENT ON COLUMN public.daily_plans.goals IS 'Weekly lead goal and daily activity targets with stored-metric or editable-assumption basis.';
CREATE INDEX daily_plans_series_idx ON public.daily_plans(company_id,series_id,plan_date) WHERE series_id IS NOT NULL;

CREATE TABLE public.daily_activity_logs (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  activity_date date NOT NULL,
  timezone text NOT NULL,
  doors_knocked integer NOT NULL DEFAULT 0 CHECK (doors_knocked BETWEEN 0 AND 100000),
  neighborhoods jsonb NOT NULL DEFAULT '[]'::jsonb,
  source text NOT NULL DEFAULT 'manual' CHECK (source='manual'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id,user_id,activity_date)
);
GRANT SELECT,INSERT,UPDATE ON public.daily_activity_logs TO authenticated;
GRANT ALL ON public.daily_activity_logs TO service_role;
ALTER TABLE public.daily_activity_logs ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.daily_activity_manager(_company uuid,_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
  SELECT public.has_company_role(_company,ARRAY['owner','admin']) OR (
    public.has_company_role(_company,ARRAY['sales_manager','pm']) AND EXISTS (
      SELECT 1 FROM public.teams t JOIN public.team_members tm ON tm.team_id=t.id AND tm.company_id=t.company_id
      WHERE t.company_id=_company AND t.manager_id=auth.uid() AND tm.user_id=_user
    )
  );
$function$;
REVOKE ALL ON FUNCTION public.daily_activity_manager(uuid,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.daily_activity_manager(uuid,uuid) TO authenticated;

CREATE POLICY "read authorized daily activity" ON public.daily_activity_logs FOR SELECT TO authenticated USING (
  public.account_operational(company_id) AND (user_id=auth.uid() OR public.daily_activity_manager(company_id,user_id))
);
CREATE POLICY "log own daily activity" ON public.daily_activity_logs FOR INSERT TO authenticated WITH CHECK (
  user_id=auth.uid() AND public.account_operational(company_id) AND public.is_member(company_id) AND source='manual'
);
CREATE POLICY "update own daily activity" ON public.daily_activity_logs FOR UPDATE TO authenticated USING (
  user_id=auth.uid() AND public.account_operational(company_id) AND public.is_member(company_id)
) WITH CHECK (
  user_id=auth.uid() AND public.account_operational(company_id) AND public.is_member(company_id) AND source='manual'
);

CREATE OR REPLACE FUNCTION public.validate_daily_activity_log() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=NEW.timezone) THEN RAISE EXCEPTION 'Enter a valid timezone'; END IF;
  IF jsonb_typeof(NEW.neighborhoods)<>'array' OR (SELECT count(*) FROM jsonb_array_elements_text(NEW.neighborhoods))>40 OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(NEW.neighborhoods) WHERE length(btrim(value))=0 OR length(value)>200) THEN
    RAISE EXCEPTION 'Keep neighborhoods to 40 names of 200 characters or fewer';
  END IF;
  NEW.updated_at:=now();
  RETURN NEW;
END $function$;
CREATE TRIGGER daily_activity_log_valid BEFORE INSERT OR UPDATE ON public.daily_activity_logs FOR EACH ROW EXECUTE FUNCTION public.validate_daily_activity_log();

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
 v_series uuid:=nullif(_payload->>'series_id','')::uuid; v_week_start date:=nullif(_payload->>'week_start','')::date;
 v_territory jsonb:=coalesce(_payload->'territory','{}'::jsonb); v_goals jsonb:=coalesce(_payload->'goals','{}'::jsonb);
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 IF NOT public.account_operational(_company) THEN RAISE EXCEPTION 'This company account is not operational'; END IF;
 IF NOT public.has_company_role(_company,ARRAY['owner','admin']) AND NOT public.has_company_role(_company,ARRAY['sales_manager','pm']) THEN RAISE EXCEPTION 'Only a company owner, administrator or team manager can manage daily plans'; END IF;
 IF v_status NOT IN ('draft','published') THEN RAISE EXCEPTION 'Unknown plan status'; END IF;
 IF v_date IS NULL OR v_start IS NULL OR v_end IS NULL OR v_end<=v_start THEN RAISE EXCEPTION 'Enter a valid date and start/end time'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=v_timezone) THEN RAISE EXCEPTION 'Enter a valid timezone'; END IF;
 IF length(v_title)>120 OR v_meeting='' OR length(v_meeting)>300 OR v_target='' OR length(v_target)>300 OR v_instructions='' OR length(v_instructions)>8000 THEN RAISE EXCEPTION 'Complete the plan title, meeting place, target area and instructions'; END IF;
 IF (v_lat IS NOT NULL AND (v_lat NOT BETWEEN -90 AND 90 OR v_lng IS NULL OR v_lng NOT BETWEEN -180 AND 180)) OR (v_lng IS NOT NULL AND v_lat IS NULL) THEN RAISE EXCEPTION 'Invalid target coordinates'; END IF;
 IF jsonb_typeof(v_territory)<>'object' OR jsonb_typeof(v_goals)<>'object' THEN RAISE EXCEPTION 'Invalid territory or goals'; END IF;
 IF (v_series IS NULL)<>(v_week_start IS NULL) THEN RAISE EXCEPTION 'Weekly series and week start must be stored together'; END IF;
 IF v_week_start IS NOT NULL AND (v_week_start<>date_trunc('week',v_week_start)::date OR v_plan_id IS NULL AND v_date<v_week_start) THEN RAISE EXCEPTION 'Invalid week start'; END IF;
 IF v_audience NOT IN ('company','team','members') THEN RAISE EXCEPTION 'Choose a plan audience'; END IF;
 IF v_audience='team' THEN
  IF v_team IS NULL OR NOT EXISTS (SELECT 1 FROM public.teams WHERE id=v_team AND company_id=_company) THEN RAISE EXCEPTION 'Choose a team from this company'; END IF;
 ELSE v_team:=NULL; END IF;
 IF NOT public.has_company_role(_company,ARRAY['owner','admin']) AND (v_audience<>'team' OR NOT public.daily_team_manager(_company,v_team)) THEN RAISE EXCEPTION 'Team managers can publish only to teams they manage'; END IF;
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
  IF NOT public.has_company_role(_company,ARRAY['owner','admin']) AND (v_existing.created_by<>auth.uid() OR NOT public.daily_team_manager(_company,v_existing.team_id)) THEN RAISE EXCEPTION 'Team managers can edit only their own managed-team plans'; END IF;
 END IF;
 v_event:=CASE WHEN v_status='draft' AND _plan_id IS NULL THEN 'draft_created' WHEN v_status='draft' THEN 'draft_updated' WHEN _plan_id IS NULL OR v_existing.status='draft' THEN 'published' ELSE 'updated' END;
 IF _plan_id IS NULL THEN
  INSERT INTO public.daily_plans (company_id,created_by,updated_by,status,title,plan_date,start_time,end_time,timezone,meeting_location,target_area,target_lat,target_lng,instructions,checklist,materials,audience_type,team_id,series_id,week_start,territory,goals)
  VALUES (_company,auth.uid(),auth.uid(),v_status,v_title,v_date,v_start,v_end,v_timezone,v_meeting,v_target,v_lat,v_lng,v_instructions,v_checklist,v_materials,v_audience,v_team,v_series,v_week_start,v_territory,v_goals) RETURNING * INTO v_plan;
 ELSE
  UPDATE public.daily_plans SET updated_by=auth.uid(),status=v_status,title=v_title,plan_date=v_date,start_time=v_start,end_time=v_end,timezone=v_timezone,meeting_location=v_meeting,target_area=v_target,target_lat=v_lat,target_lng=v_lng,instructions=v_instructions,checklist=v_checklist,materials=v_materials,audience_type=v_audience,team_id=v_team,series_id=v_series,week_start=v_week_start,territory=v_territory,goals=v_goals,updated_at=now() WHERE id=_plan_id RETURNING * INTO v_plan;
 END IF;
 DELETE FROM public.daily_plan_recipients r WHERE r.plan_id=v_plan.id AND NOT EXISTS (
  SELECT 1 FROM public.company_members cm LEFT JOIN public.team_members tm ON tm.company_id=cm.company_id AND tm.user_id=cm.user_id AND tm.team_id=v_team
  WHERE cm.company_id=_company AND cm.user_id=r.user_id AND ((v_status='published' AND v_audience='company') OR (v_status='published' AND v_audience='team' AND tm.user_id IS NOT NULL) OR (v_audience='members' AND cm.user_id=ANY(v_user_ids))));
 INSERT INTO public.daily_plan_recipients (plan_id,company_id,user_id)
 SELECT v_plan.id,_company,cm.user_id FROM public.company_members cm LEFT JOIN public.team_members tm ON tm.company_id=cm.company_id AND tm.user_id=cm.user_id AND tm.team_id=v_team
 WHERE cm.company_id=_company AND ((v_status='published' AND v_audience='company') OR (v_status='published' AND v_audience='team' AND tm.user_id IS NOT NULL) OR (v_audience='members' AND cm.user_id=ANY(v_user_ids)))
 ON CONFLICT (plan_id,user_id) DO NOTHING;
 IF v_status='published' AND NOT EXISTS (SELECT 1 FROM public.daily_plan_recipients WHERE plan_id=v_plan.id) THEN RAISE EXCEPTION 'This plan has no recipients'; END IF;
 INSERT INTO public.access_audit (company_id,actor,action,detail) VALUES (_company,auth.uid(),'daily_plan_'||v_event,jsonb_build_object('plan_id',v_plan.id,'series_id',v_plan.series_id,'status',v_status,'plan_date',v_plan.plan_date,'audience',v_audience)::text);
 IF v_status='published' THEN
  INSERT INTO public.app_notifications (company_id,recipient_id,kind,title,body,href,metadata)
  SELECT _company,r.user_id,'daily_plan_'||v_event,'Daily plan '||v_event,v_plan.title||' · '||to_char(v_plan.plan_date,'Mon DD, YYYY')||' · '||to_char(v_plan.start_time,'HH24:MI')||' '||v_plan.timezone||' · '||v_plan.meeting_location,'/dashboard/plan',jsonb_build_object('plan_id',v_plan.id,'series_id',v_plan.series_id,'event',v_event)
  FROM public.daily_plan_recipients r WHERE r.plan_id=v_plan.id AND r.user_id<>auth.uid();
 END IF;
 RETURN v_plan;
END $function$;
REVOKE ALL ON FUNCTION public.save_daily_plan(uuid,uuid,jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.save_daily_plan(uuid,uuid,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_daily_plan_series(_company uuid,_series uuid,_payload jsonb,_dates date[]) RETURNS SETOF public.daily_plans
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE v_date date; v_plan public.daily_plans; v_existing_id uuid; v_week date; v_count integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 IF _series IS NULL OR _dates IS NULL OR cardinality(_dates)<1 OR cardinality(_dates)>7 THEN RAISE EXCEPTION 'Choose between one and seven daily assignments'; END IF;
 IF (SELECT count(DISTINCT d) FROM unnest(_dates) d)<>cardinality(_dates) THEN RAISE EXCEPTION 'Weekly dates must be unique'; END IF;
 v_week:=date_trunc('week',(SELECT min(d) FROM unnest(_dates) d))::date;
 IF EXISTS (SELECT 1 FROM unnest(_dates) d WHERE d<v_week OR d>v_week+6) THEN RAISE EXCEPTION 'Weekly assignments must stay in one Monday-Sunday week'; END IF;
 SELECT count(*) INTO v_count FROM public.daily_plans WHERE company_id=_company AND series_id=_series;
 IF v_count>0 AND NOT EXISTS (SELECT 1 FROM public.daily_plans WHERE company_id=_company AND series_id=_series AND status='draft') THEN RAISE EXCEPTION 'This weekly series is already published; edit its daily assignments individually'; END IF;
 FOREACH v_date IN ARRAY _dates LOOP
  SELECT id INTO v_existing_id FROM public.daily_plans WHERE company_id=_company AND series_id=_series AND plan_date=v_date;
  v_plan:=public.save_daily_plan(_company,v_existing_id,jsonb_set(jsonb_set(jsonb_set(_payload,'{plan_date}',to_jsonb(v_date::text)),'{series_id}',to_jsonb(_series::text)),'{week_start}',to_jsonb(v_week::text)));
  RETURN NEXT v_plan;
 END LOOP;
 RETURN;
END $function$;
REVOKE ALL ON FUNCTION public.save_daily_plan_series(uuid,uuid,jsonb,date[]) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.save_daily_plan_series(uuid,uuid,jsonb,date[]) TO authenticated;
