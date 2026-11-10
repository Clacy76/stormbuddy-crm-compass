CREATE OR REPLACE FUNCTION public.reset_sandbox_company(_company uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE t text;
BEGIN
  IF NOT public.is_sandbox_company(_company) THEN RAISE EXCEPTION 'Only demo companies can be reset'; END IF;
  IF NOT (public.is_super_admin() OR EXISTS (SELECT 1 FROM public.sandbox_users WHERE user_id = auth.uid() AND company_id = _company)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  FOREACH t IN ARRAY ARRAY['commercial_proposals','commercial_sections','commercial_buildings','commercial_properties','crm_records','company_records','roof_measurements','material_orders','proposals','documents','supplements','lead_photos','field_uploads','commissions','crew_assignments','crews','marketing_content','marketing_campaigns','marketing_contacts'] LOOP
    BEGIN EXECUTE format('DELETE FROM public.%I WHERE company_id = $1', t) USING _company;
    EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped %: %', t, SQLERRM; END;
  END LOOP;
  -- crm_state.id is text; compare as text (uuid = text previously aborted the whole reset).
  DELETE FROM public.crm_state WHERE company_id = _company OR id = _company::text;
  INSERT INTO public.sandbox_events (user_id, company_id, event) VALUES (COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000'), _company, 'reset');
END $function$;