CREATE OR REPLACE FUNCTION public.import_screenshot_lead(_company uuid,_request uuid,_payload jsonb,_resolution jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE
  v_prior public.screenshot_lead_imports; v_lead public.crm_records; v_matches jsonb; v_match_count integer;
  v_mode text:=coalesce(_resolution->>'mode',''); v_duplicate text:=coalesce(_resolution->>'duplicateId','');
  v_rec text; v_data jsonb; v_existing jsonb;
  v_name text:=btrim(coalesce(_payload->>'name','')); v_phone text:=btrim(coalesce(_payload->>'phone',''));
  v_email text:=lower(btrim(coalesce(_payload->>'email',''))); v_address text:=btrim(coalesce(_payload->>'address',''));
  v_notes text:=btrim(coalesce(_payload->>'notes','')); v_phone_key text:=right(regexp_replace(v_phone,'\D','','g'),10);
  v_address_key text:=regexp_replace(lower(v_address),'[^a-z0-9]','','g');
  v_lat double precision; v_lng double precision; v_verified boolean:=false; v_rep text; v_note_log jsonb:='[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.account_operational(_company) THEN RAISE EXCEPTION 'This company account is not operational'; END IF;
  IF NOT public.has_perm(_company,'leads','create') THEN RAISE EXCEPTION 'Lead creation permission required'; END IF;
  IF v_name='' OR length(v_name)>160 OR length(v_phone)>60 OR length(v_email)>254 OR length(v_address)>300 OR length(v_notes)>4000 THEN RAISE EXCEPTION 'Review the lead name and field lengths'; END IF;
  IF v_email<>'' AND v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Enter a valid email address'; END IF;
  SELECT * INTO v_prior FROM public.screenshot_lead_imports WHERE company_id=_company AND user_id=auth.uid() AND import_key=_request;
  IF FOUND THEN
    SELECT * INTO v_lead FROM public.crm_records WHERE company_id=_company AND kind='leads' AND rec_id=v_prior.lead_rec_id AND public.row_allowed(company_id,kind,'view',owner_id,assignees);
    IF NOT FOUND THEN RAISE EXCEPTION 'The previously imported lead is no longer available to you'; END IF;
    RETURN jsonb_build_object('status','saved','action','existing_request','lead',v_lead.data);
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_company::text||':screenshot-lead-import'));
  IF v_address<>'' AND _payload->'addressVerification'->>'status'='verified' THEN
    v_lat:=nullif(_payload->>'lat','')::double precision; v_lng:=nullif(_payload->>'lng','')::double precision;
    v_verified:=v_lat BETWEEN -90 AND 90 AND v_lng BETWEEN -180 AND 180 AND (v_lat<>0 OR v_lng<>0);
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',rec_id,'name',data->>'name','address',data->>'address','phone',data->>'phone','email',data->>'email')),'[]'::jsonb),count(*)
    INTO v_matches,v_match_count FROM public.crm_records r
    WHERE company_id=_company AND kind='leads' AND public.row_allowed(company_id,kind,'view',owner_id,assignees)
      AND ((v_phone_key<>'' AND length(right(regexp_replace(coalesce(data->>'phone',''),'\D','','g'),10))>=7 AND right(regexp_replace(coalesce(data->>'phone',''),'\D','','g'),10)=v_phone_key)
        OR (v_address_key<>'' AND regexp_replace(lower(coalesce(data->>'address','')),'[^a-z0-9]','','g')=v_address_key));
  IF v_match_count>0 AND v_mode='' THEN RETURN jsonb_build_object('status','duplicates','duplicates',v_matches); END IF;
  IF v_match_count>0 AND v_duplicate<>'' AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_matches) m WHERE m->>'id'=v_duplicate) THEN RAISE EXCEPTION 'Choose one of the current duplicate matches'; END IF;
  IF v_match_count>0 AND v_mode='merge_missing' THEN
    IF v_duplicate='' THEN RAISE EXCEPTION 'Choose the existing lead to update'; END IF;
    IF NOT public.has_perm(_company,'leads','edit') THEN RAISE EXCEPTION 'Lead edit permission required'; END IF;
    SELECT * INTO v_lead FROM public.crm_records WHERE company_id=_company AND kind='leads' AND rec_id=v_duplicate AND public.row_allowed(company_id,kind,'edit',owner_id,assignees) FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'You cannot edit that existing lead'; END IF;
    v_existing:=v_lead.data; v_data:=v_existing;
    IF btrim(coalesce(v_existing->>'phone',''))='' AND v_phone<>'' THEN v_data:=jsonb_set(v_data,'{phone}',to_jsonb(v_phone)); END IF;
    IF btrim(coalesce(v_existing->>'email',''))='' AND v_email<>'' THEN v_data:=jsonb_set(v_data,'{email}',to_jsonb(v_email)); END IF;
    IF btrim(coalesce(v_existing->>'address',''))='' AND v_address<>'' THEN
      v_data:=jsonb_set(v_data,'{address}',to_jsonb(v_address));
      FOREACH v_rec IN ARRAY ARRAY['city','state','zip'] LOOP IF btrim(coalesce(_payload->>v_rec,''))<>'' THEN v_data:=jsonb_set(v_data,ARRAY[v_rec],to_jsonb(btrim(_payload->>v_rec))); END IF; END LOOP;
    END IF;
    IF v_verified AND (v_existing->>'lat') IS NULL AND (v_existing->>'lng') IS NULL THEN
      v_data:=jsonb_set(v_data,'{lat}',to_jsonb(v_lat)); v_data:=jsonb_set(v_data,'{lng}',to_jsonb(v_lng));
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
      'id',v_rec,'name',v_name,'phone',nullif(v_phone,''),'email',nullif(v_email,''),'address',v_address,
      'city',nullif(btrim(coalesce(_payload->>'city','')),''),'state',nullif(btrim(coalesce(_payload->>'state','')),''),'zip',nullif(btrim(coalesce(_payload->>'zip','')),''),
      'propertyType',nullif(_payload->>'propertyType',''),'source','Screenshot import','status','New','value',0,'rep',coalesce(v_rep,'You'),'created',current_date,
      'lat',CASE WHEN v_verified THEN v_lat END,'lng',CASE WHEN v_verified THEN v_lng END,'noteLog',v_note_log,
      'addressVerification',CASE WHEN v_address='' THEN jsonb_build_object('status','missing') WHEN v_verified THEN jsonb_build_object('status','verified','source',left(coalesce(_payload->'addressVerification'->>'source','Address selection'),80),'verifiedAt',now()) ELSE jsonb_build_object('status','unverified') END
    ));
    INSERT INTO public.crm_records (company_id,kind,rec_id,data,owner_id,assignees) VALUES (_company,'leads',v_rec,v_data,auth.uid(),'{}');
  END IF;
  INSERT INTO public.screenshot_lead_imports (company_id,user_id,import_key,lead_rec_id) VALUES (_company,auth.uid(),_request,v_rec);
  INSERT INTO public.access_audit (company_id,actor,action,detail,lead_rec_id) VALUES (_company,auth.uid(),'screenshot_lead_import',v_mode,v_rec);
  RETURN jsonb_build_object('status','saved','action',CASE WHEN v_match_count>0 AND v_mode='merge_missing' THEN 'merged_missing' WHEN v_match_count>0 THEN 'created_separate' ELSE 'created' END,'lead',v_data);
END $function$;
REVOKE ALL ON FUNCTION public.import_screenshot_lead(uuid,uuid,jsonb,jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.import_screenshot_lead(uuid,uuid,jsonb,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.add_personal_route_stop(_company uuid,_lead text,_date date,_make_next boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE v_lead public.crm_records; v_stop public.daily_route_stops; v_position integer; v_fixed time; v_next boolean:=false; v_already boolean:=false;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_operational(_company) OR NOT public.has_perm(_company,'leads','view') THEN RAISE EXCEPTION 'Lead view permission required'; END IF;
  IF _date<current_date-1 OR _date>current_date+1 THEN RAISE EXCEPTION 'Choose today in your local timezone'; END IF;
  SELECT * INTO v_lead FROM public.crm_records WHERE company_id=_company AND kind='leads' AND rec_id=_lead AND public.row_allowed(company_id,kind,'view',owner_id,assignees);
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found or unavailable'; END IF;
  IF v_lead.data->'addressVerification'->>'status'<>'verified' OR btrim(coalesce(v_lead.data->>'address',''))='' OR (v_lead.data->>'lat') IS NULL OR (v_lead.data->>'lng') IS NULL THEN RAISE EXCEPTION 'Select and verify a complete property address before routing this lead'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_company::text||auth.uid()::text||_date::text||':route'));
  SELECT min((data->>'time')::time) INTO v_fixed FROM public.crm_records a
    WHERE company_id=_company AND kind='appointments' AND data->>'date'=_date::text AND data->>'client'=v_lead.data->>'name'
      AND public.row_allowed(company_id,kind,'view',owner_id,assignees) AND coalesce(data->>'time','')~'^[0-9]{2}:[0-9]{2}';
  SELECT * INTO v_stop FROM public.daily_route_stops WHERE company_id=_company AND user_id=auth.uid() AND route_date=_date AND lead_rec_id=_lead;
  v_already:=FOUND;
  IF NOT v_already THEN
    SELECT coalesce(max(position),0)+1 INTO v_position FROM public.daily_route_stops WHERE company_id=_company AND user_id=auth.uid() AND route_date=_date;
    v_next:=_make_next AND v_fixed IS NULL;
    IF v_next THEN UPDATE public.daily_route_stops SET is_next=false,updated_at=now() WHERE company_id=_company AND user_id=auth.uid() AND route_date=_date AND is_next; END IF;
    INSERT INTO public.daily_route_stops (company_id,user_id,route_date,lead_rec_id,customer_name,address,lat,lng,position,fixed_time,is_next)
      VALUES (_company,auth.uid(),_date,_lead,left(v_lead.data->>'name',160),left(v_lead.data->>'address',300),(v_lead.data->>'lat')::double precision,(v_lead.data->>'lng')::double precision,v_position,v_fixed,v_next) RETURNING * INTO v_stop;
  ELSIF _make_next AND v_stop.fixed_time IS NULL THEN
    UPDATE public.daily_route_stops SET is_next=false,updated_at=now() WHERE company_id=_company AND user_id=auth.uid() AND route_date=_date AND is_next;
    UPDATE public.daily_route_stops SET is_next=true,updated_at=now() WHERE id=v_stop.id RETURNING * INTO v_stop;
  END IF;
  INSERT INTO public.access_audit (company_id,actor,action,detail,lead_rec_id) VALUES (_company,auth.uid(),'personal_route_add',_date::text,_lead);
  RETURN jsonb_build_object('stop',to_jsonb(v_stop),'already',v_already,'fixedAppointment',v_fixed IS NOT NULL);
END $function$;
REVOKE ALL ON FUNCTION public.add_personal_route_stop(uuid,text,date,boolean) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.add_personal_route_stop(uuid,text,date,boolean) TO authenticated;