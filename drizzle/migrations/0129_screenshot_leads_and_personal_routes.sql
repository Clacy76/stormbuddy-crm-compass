CREATE TABLE public.screenshot_lead_imports (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  import_key uuid NOT NULL,
  lead_rec_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id,user_id,import_key)
);
GRANT SELECT ON public.screenshot_lead_imports TO authenticated;
GRANT ALL ON public.screenshot_lead_imports TO service_role;
ALTER TABLE public.screenshot_lead_imports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own screenshot lead imports" ON public.screenshot_lead_imports FOR SELECT TO authenticated
  USING (user_id=auth.uid() AND public.account_operational(company_id) AND public.is_member(company_id));

CREATE TABLE public.daily_route_stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  route_date date NOT NULL,
  lead_rec_id text NOT NULL,
  customer_name text NOT NULL,
  address text NOT NULL,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  position integer NOT NULL CHECK (position BETWEEN 1 AND 500),
  fixed_time time,
  is_next boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id,user_id,route_date,lead_rec_id),
  CHECK (fixed_time IS NULL OR NOT is_next)
);
GRANT SELECT ON public.daily_route_stops TO authenticated;
GRANT ALL ON public.daily_route_stops TO service_role;
ALTER TABLE public.daily_route_stops ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX daily_route_one_next_idx ON public.daily_route_stops (company_id,user_id,route_date) WHERE is_next;
CREATE INDEX daily_route_owner_date_idx ON public.daily_route_stops (company_id,user_id,route_date,position);
CREATE POLICY "read own daily route stops" ON public.daily_route_stops FOR SELECT TO authenticated
  USING (user_id=auth.uid() AND public.account_operational(company_id) AND public.is_member(company_id));

CREATE TABLE public.personal_lead_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  lead_rec_id text NOT NULL,
  due_date date NOT NULL,
  note text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id,user_id,lead_rec_id,due_date)
);
GRANT SELECT ON public.personal_lead_reminders TO authenticated;
GRANT ALL ON public.personal_lead_reminders TO service_role;
ALTER TABLE public.personal_lead_reminders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own personal lead reminders" ON public.personal_lead_reminders FOR SELECT TO authenticated
  USING (user_id=auth.uid() AND public.account_operational(company_id) AND public.is_member(company_id));

CREATE OR REPLACE FUNCTION public.import_screenshot_lead(_company uuid,_request uuid,_payload jsonb,_resolution jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE
  v_prior public.screenshot_lead_imports;
  v_lead public.crm_records;
  v_matches jsonb;
  v_match_count integer;
  v_mode text:=coalesce(_resolution->>'mode','');
  v_duplicate text:=coalesce(_resolution->>'duplicateId','');
  v_rec text;
  v_data jsonb;
  v_existing jsonb;
  v_name text:=btrim(coalesce(_payload->>'name',''));
  v_phone text:=btrim(coalesce(_payload->>'phone',''));
  v_email text:=lower(btrim(coalesce(_payload->>'email','')));
  v_address text:=btrim(coalesce(_payload->>'address',''));
  v_notes text:=btrim(coalesce(_payload->>'notes',''));
  v_phone_key text:=right(regexp_replace(v_phone,'\D','','g'),10);
  v_address_key text:=regexp_replace(lower(v_address),'[^a-z0-9]','','g');
  v_lat double precision;
  v_lng double precision;
  v_verified boolean:=false;
  v_rep text;
  v_note_log jsonb:='[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.account_operational(_company) THEN RAISE EXCEPTION 'This company account is not operational'; END IF;
  IF NOT public.has_perm(_company,'leads','create') THEN RAISE EXCEPTION 'Lead creation permission required'; END IF;
  IF v_name='' OR length(v_name)>160 OR length(v_phone)>60 OR length(v_email)>254 OR length(v_address)>300 OR length(v_notes)>4000 THEN
    RAISE EXCEPTION 'Review the lead name and field lengths';
  END IF;
  IF v_email<>'' AND v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Enter a valid email address'; END IF;
  SELECT * INTO v_prior FROM public.screenshot_lead_imports WHERE company_id=_company AND user_id=auth.uid() AND import_key=_request;
  IF FOUND THEN
    SELECT * INTO v_lead FROM public.crm_records WHERE company_id=_company AND kind='leads' AND rec_id=v_prior.lead_rec_id
      AND public.row_allowed(company_id,kind,'view',owner_id,assignees);
    IF NOT FOUND THEN RAISE EXCEPTION 'The previously imported lead is no longer available to you'; END IF;
    RETURN jsonb_build_object('status','saved','action','existing_request','lead',v_lead.data);
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_company::text||':screenshot-lead-import'));
  IF v_address<>'' AND _payload->'addressVerification'->>'status'='verified' THEN
    v_lat:=nullif(_payload->>'lat','')::double precision;
    v_lng:=nullif(_payload->>'lng','')::double precision;
    v_verified:=v_lat BETWEEN -90 AND 90 AND v_lng BETWEEN -180 AND 180 AND (v_lat<>0 OR v_lng<>0);
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',rec_id,'name',data->>'name','address',data->>'address','phone',data->>'phone','email',data->>'email')),'[]'::jsonb),count(*)
    INTO v_matches,v_match_count
    FROM public.crm_records r
    WHERE company_id=_company AND kind='leads' AND public.row_allowed(company_id,kind,'view',owner_id,assignees)
      AND ((v_phone_key<>'' AND length(right(regexp_replace(coalesce(data->>'phone',''),'\D','','g'),10))>=7 AND right(regexp_replace(coalesce(data->>'phone',''),'\D','','g'),10)=v_phone_key)
        OR (v_address_key<>'' AND regexp_replace(lower(coalesce(data->>'address','')),'[^a-z0-9]','','g')=v_address_key));
  IF v_match_count>0 AND v_mode='' THEN RETURN jsonb_build_object('status','duplicates','duplicates',v_matches); END IF;
  IF v_match_count>0 AND v_duplicate<>'' AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_matches) m WHERE m->>'id'=v_duplicate) THEN
    RAISE EXCEPTION 'Choose one of the current duplicate matches';
  END IF;
  IF v_match_count>0 AND v_mode='merge_missing' THEN
    IF v_duplicate='' THEN RAISE EXCEPTION 'Choose the existing lead to update'; END IF;
    IF NOT public.has_perm(_company,'leads','edit') THEN RAISE EXCEPTION 'Lead edit permission required'; END IF;
    SELECT * INTO v_lead FROM public.crm_records WHERE company_id=_company AND kind='leads' AND rec_id=v_duplicate
      AND public.row_allowed(company_id,kind,'edit',owner_id,assignees) FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'You cannot edit that existing lead'; END IF;
    v_existing:=v_lead.data;
    v_data:=v_existing;
    IF btrim(coalesce(v_existing->>'phone',''))='' AND v_phone<>'' THEN v_data:=jsonb_set(v_data,'{phone}',to_jsonb(v_phone)); END IF;
    IF btrim(coalesce(v_existing->>'email',''))='' AND v_email<>'' THEN v_data:=jsonb_set(v_data,'{email}',to_jsonb(v_email)); END IF;
    IF btrim(coalesce(v_existing->>'address',''))='' AND v_address<>'' THEN
      v_data:=jsonb_set(v_data,'{address}',to_jsonb(v_address));
      FOREACH v_rec IN ARRAY ARRAY['city','state','zip'] LOOP
        IF btrim(coalesce(_payload->>v_rec,''))<>'' THEN v_data:=jsonb_set(v_data,ARRAY[v_rec],to_jsonb(btrim(_payload->>v_rec))); END IF;
      END LOOP;
    END IF;
    IF v_verified AND (v_existing->>'lat') IS NULL AND (v_existing->>'lng') IS NULL THEN
      v_data:=jsonb_set(v_data,'{lat}',to_jsonb(v_lat));
      v_data:=jsonb_set(v_data,'{lng}',to_jsonb(v_lng));
      v_data:=jsonb_set(v_data,'{addressVerification}',jsonb_build_object('status','verified','source',left(coalesce(_payload->'addressVerification'->>'source','Address selection'),80),'verifiedAt',now()));
    END IF;
    IF v_notes<>'' THEN
      v_note_log:=coalesce(v_existing->'noteLog','[]'::jsonb)||jsonb_build_array(jsonb_build_object('at',now(),'text',v_notes,'source','Screenshot import'));
      v_data:=jsonb_set(v_data,'{noteLog}',v_note_log);
    END IF;
    UPDATE public.crm_records SET data=v_data,updated_at=now() WHERE company_id=_company AND kind='leads' AND rec_id=v_duplicate;
    v_rec:=v_duplicate;
  ELSIF v_match_count>0 AND v_mode<>'create_separate' THEN
    RAISE EXCEPTION 'Resolve the duplicate match before importing';
  ELSE
    v_rec:='L-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
    IF v_notes<>'' THEN v_note_log:=jsonb_build_array(jsonb_build_object('at',now(),'text',v_notes,'source','Screenshot import')); END IF;
    SELECT coalesce(nullif(display_name,''),nullif(email,''),'You') INTO v_rep FROM public.profiles WHERE id=auth.uid();
    v_data:=jsonb_strip_nulls(jsonb_build_object(
      'id',v_rec,'name',v_name,'phone',nullif(v_phone,''),'email',nullif(v_email,''),
      'address',v_address,'city',nullif(btrim(coalesce(_payload->>'city','')),''),'state',nullif(btrim(coalesce(_payload->>'state','')),''),'zip',nullif(btrim(coalesce(_payload->>'zip','')),''),
      'propertyType',coalesce(nullif(_payload->>'propertyType',''),'Residential'),'source','Screenshot import','status','New','value',0,
      'rep',coalesce(v_rep,'You'),'created',current_date,'lat',CASE WHEN v_verified THEN v_lat END,'lng',CASE WHEN v_verified THEN v_lng END,
      'noteLog',v_note_log,
      'addressVerification',CASE WHEN v_address='' THEN jsonb_build_object('status','missing') WHEN v_verified THEN jsonb_build_object('status','verified','source',left(coalesce(_payload->'addressVerification'->>'source','Address selection'),80),'verifiedAt',now()) ELSE jsonb_build_object('status','unverified') END
    ));
    INSERT INTO public.crm_records (company_id,kind,rec_id,data,owner_id,assignees) VALUES (_company,'leads',v_rec,v_data,auth.uid(),'{}');
  END IF;
  INSERT INTO public.screenshot_lead_imports (company_id,user_id,import_key,lead_rec_id) VALUES (_company,auth.uid(),_request,v_rec);
  INSERT INTO public.access_audit (company_id,actor,action,detail,lead_rec_id) VALUES (_company,auth.uid(),'screenshot_lead_import',v_mode<>'' ,v_rec);
  RETURN jsonb_build_object('status','saved','action',CASE WHEN v_match_count>0 AND v_mode='merge_missing' THEN 'merged_missing' WHEN v_match_count>0 THEN 'created_separate' ELSE 'created' END,'lead',v_data);
END $function$;
REVOKE ALL ON FUNCTION public.import_screenshot_lead(uuid,uuid,jsonb,jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.import_screenshot_lead(uuid,uuid,jsonb,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.add_personal_route_stop(_company uuid,_lead text,_date date,_make_next boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE v_lead public.crm_records; v_stop public.daily_route_stops; v_position integer; v_fixed time; v_next boolean:=false;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_operational(_company) OR NOT public.has_perm(_company,'leads','view') THEN RAISE EXCEPTION 'Lead view permission required'; END IF;
  IF _date<current_date-1 OR _date>current_date+1 THEN RAISE EXCEPTION 'Choose today in your local timezone'; END IF;
  SELECT * INTO v_lead FROM public.crm_records WHERE company_id=_company AND kind='leads' AND rec_id=_lead AND public.row_allowed(company_id,kind,'view',owner_id,assignees);
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found or unavailable'; END IF;
  IF v_lead.data->'addressVerification'->>'status'<>'verified' OR btrim(coalesce(v_lead.data->>'address',''))=''
    OR (v_lead.data->>'lat') IS NULL OR (v_lead.data->>'lng') IS NULL THEN
    RAISE EXCEPTION 'Select and verify a complete property address before routing this lead';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_company::text||auth.uid()::text||_date::text||':route'));
  SELECT min((data->>'time')::time) INTO v_fixed FROM public.crm_records a
    WHERE company_id=_company AND kind='appointments' AND data->>'date'=_date::text AND data->>'client'=v_lead.data->>'name'
      AND public.row_allowed(company_id,kind,'view',owner_id,assignees) AND coalesce(data->>'time','')~'^[0-9]{2}:[0-9]{2}';
  SELECT * INTO v_stop FROM public.daily_route_stops WHERE company_id=_company AND user_id=auth.uid() AND route_date=_date AND lead_rec_id=_lead;
  IF NOT FOUND THEN
    SELECT coalesce(max(position),0)+1 INTO v_position FROM public.daily_route_stops WHERE company_id=_company AND user_id=auth.uid() AND route_date=_date;
    v_next:=_make_next AND v_fixed IS NULL;
    IF v_next THEN UPDATE public.daily_route_stops SET is_next=false,updated_at=now() WHERE company_id=_company AND user_id=auth.uid() AND route_date=_date AND is_next; END IF;
    INSERT INTO public.daily_route_stops (company_id,user_id,route_date,lead_rec_id,customer_name,address,lat,lng,position,fixed_time,is_next)
      VALUES (_company,auth.uid(),_date,_lead,left(v_lead.data->>'name',160),left(v_lead.data->>'address',300),(v_lead.data->>'lat')::double precision,(v_lead.data->>'lng')::double precision,v_position,v_fixed,v_next)
      RETURNING * INTO v_stop;
  ELSIF _make_next AND v_stop.fixed_time IS NULL THEN
    UPDATE public.daily_route_stops SET is_next=false,updated_at=now() WHERE company_id=_company AND user_id=auth.uid() AND route_date=_date AND is_next;
    UPDATE public.daily_route_stops SET is_next=true,updated_at=now() WHERE id=v_stop.id RETURNING * INTO v_stop;
  END IF;
  INSERT INTO public.access_audit (company_id,actor,action,detail,lead_rec_id) VALUES (_company,auth.uid(),'personal_route_add',_date::text,_lead);
  RETURN jsonb_build_object('stop',to_jsonb(v_stop),'already',FOUND,'fixedAppointment',v_fixed IS NOT NULL);
END $function$;
REVOKE ALL ON FUNCTION public.add_personal_route_stop(uuid,text,date,boolean) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.add_personal_route_stop(uuid,text,date,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_personal_route_next(_company uuid,_stop uuid)
RETURNS public.daily_route_stops LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE v_stop public.daily_route_stops;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_operational(_company) THEN RAISE EXCEPTION 'Route unavailable'; END IF;
  SELECT * INTO v_stop FROM public.daily_route_stops WHERE id=_stop AND company_id=_company AND user_id=auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Route stop not found'; END IF;
  IF v_stop.fixed_time IS NOT NULL THEN RAISE EXCEPTION 'This stop keeps its fixed appointment time; choose a flexible stop as next'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_company::text||auth.uid()::text||v_stop.route_date::text||':route'));
  UPDATE public.daily_route_stops SET is_next=false,updated_at=now() WHERE company_id=_company AND user_id=auth.uid() AND route_date=v_stop.route_date AND is_next;
  UPDATE public.daily_route_stops SET is_next=true,updated_at=now() WHERE id=_stop RETURNING * INTO v_stop;
  RETURN v_stop;
END $function$;
REVOKE ALL ON FUNCTION public.set_personal_route_next(uuid,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.set_personal_route_next(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.add_personal_lead_reminder(_company uuid,_lead text,_due date,_note text)
RETURNS public.personal_lead_reminders LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE v_reminder public.personal_lead_reminders;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_operational(_company) OR NOT public.has_perm(_company,'leads','edit') THEN RAISE EXCEPTION 'Lead edit permission required'; END IF;
  IF _due<current_date-1 OR _due>current_date+366 OR length(btrim(coalesce(_note,'')))>500 THEN RAISE EXCEPTION 'Choose a valid follow-up date and note'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.crm_records r WHERE company_id=_company AND kind='leads' AND rec_id=_lead AND public.row_allowed(company_id,kind,'edit',owner_id,assignees)) THEN RAISE EXCEPTION 'Lead not found or unavailable'; END IF;
  INSERT INTO public.personal_lead_reminders (company_id,user_id,lead_rec_id,due_date,note)
    VALUES (_company,auth.uid(),_lead,_due,left(btrim(coalesce(_note,'Follow up')),500))
    ON CONFLICT (company_id,user_id,lead_rec_id,due_date) DO UPDATE SET note=EXCLUDED.note,status='open',updated_at=now()
    RETURNING * INTO v_reminder;
  INSERT INTO public.access_audit (company_id,actor,action,detail,lead_rec_id) VALUES (_company,auth.uid(),'personal_lead_reminder',_due::text,_lead);
  RETURN v_reminder;
END $function$;
REVOKE ALL ON FUNCTION public.add_personal_lead_reminder(uuid,text,date,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.add_personal_lead_reminder(uuid,text,date,text) TO authenticated;

REVOKE INSERT,UPDATE,DELETE ON public.screenshot_lead_imports FROM authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.daily_route_stops FROM authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.personal_lead_reminders FROM authenticated;
COMMENT ON TABLE public.screenshot_lead_imports IS 'Idempotency receipts only; source screenshots and image data are never stored.';
COMMENT ON TABLE public.daily_route_stops IS 'Personal verified-address route stops; appointment-derived fixed times are never reordered by Make Next Stop.';
COMMENT ON TABLE public.personal_lead_reminders IS 'Personal in-app follow-up reminders; no email, SMS or push delivery is claimed.';