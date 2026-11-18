CREATE OR REPLACE FUNCTION public.correct_imported_lead_destination(_company uuid,_lead text,_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE v_lead public.crm_records; v_data jsonb; v_address text:=btrim(coalesce(_payload->>'address','')); v_verified boolean:=false; v_lat double precision; v_lng double precision;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_operational(_company) OR NOT public.has_perm(_company,'leads','edit') THEN RAISE EXCEPTION 'Lead edit permission required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.screenshot_lead_imports WHERE company_id=_company AND user_id=auth.uid() AND lead_rec_id=_lead) THEN RAISE EXCEPTION 'This destination correction is limited to your screenshot-imported leads'; END IF;
  SELECT * INTO v_lead FROM public.crm_records WHERE company_id=_company AND kind='leads' AND rec_id=_lead AND public.row_allowed(company_id,kind,'edit',owner_id,assignees) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found or unavailable'; END IF;
  IF length(v_address)>300 THEN RAISE EXCEPTION 'Address is too long'; END IF;
  IF v_address<>'' AND _payload->'addressVerification'->>'status'='verified' THEN
    v_lat:=nullif(_payload->>'lat','')::double precision; v_lng:=nullif(_payload->>'lng','')::double precision;
    v_verified:=v_lat BETWEEN -90 AND 90 AND v_lng BETWEEN -180 AND 180 AND (v_lat<>0 OR v_lng<>0);
  END IF;
  IF _payload->'addressVerification'->>'status'='verified' AND NOT v_verified THEN RAISE EXCEPTION 'Choose a mapped address suggestion'; END IF;
  v_data:=jsonb_set(v_lead.data,'{address}',to_jsonb(v_address),true);
  v_data:=jsonb_set(v_data,'{addressVerification}',CASE WHEN v_address='' THEN jsonb_build_object('status','missing') WHEN v_verified THEN jsonb_build_object('status','verified','source',left(coalesce(_payload->'addressVerification'->>'source','Address selection'),80),'verifiedAt',now()) ELSE jsonb_build_object('status','unverified') END,true);
  IF v_verified THEN v_data:=jsonb_set(jsonb_set(v_data,'{lat}',to_jsonb(v_lat),true),'{lng}',to_jsonb(v_lng),true); ELSE v_data:=v_data-'lat'-'lng'; END IF;
  UPDATE public.crm_records SET data=v_data,updated_at=now() WHERE company_id=_company AND kind='leads' AND rec_id=_lead;
  UPDATE public.daily_route_stops SET address=v_address,lat=v_lat,lng=v_lng,updated_at=now() WHERE company_id=_company AND user_id=auth.uid() AND lead_rec_id=_lead AND v_verified;
  INSERT INTO public.access_audit (company_id,actor,action,detail,lead_rec_id) VALUES (_company,auth.uid(),'screenshot_lead_destination_corrected',CASE WHEN v_verified THEN 'verified' WHEN v_address='' THEN 'missing' ELSE 'unverified' END,_lead);
  RETURN v_data;
END $function$;
REVOKE ALL ON FUNCTION public.correct_imported_lead_destination(uuid,text,jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.correct_imported_lead_destination(uuid,text,jsonb) TO authenticated;