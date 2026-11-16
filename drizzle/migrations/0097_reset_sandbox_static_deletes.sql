CREATE OR REPLACE FUNCTION public.reset_sandbox_company(_company uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF NOT public.is_sandbox_company(_company) THEN RAISE EXCEPTION 'Only demo companies can be reset'; END IF;
  IF NOT (public.is_super_admin() OR EXISTS (SELECT 1 FROM public.sandbox_users WHERE user_id = auth.uid() AND company_id = _company)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  BEGIN DELETE FROM public.commercial_proposals WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped commercial_proposals: %', SQLERRM; END;
  BEGIN DELETE FROM public.commercial_sections WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped commercial_sections: %', SQLERRM; END;
  BEGIN DELETE FROM public.commercial_buildings WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped commercial_buildings: %', SQLERRM; END;
  BEGIN DELETE FROM public.commercial_properties WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped commercial_properties: %', SQLERRM; END;
  BEGIN DELETE FROM public.crm_records WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped crm_records: %', SQLERRM; END;
  BEGIN DELETE FROM public.company_records WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped company_records: %', SQLERRM; END;
  BEGIN DELETE FROM public.roof_measurements WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped roof_measurements: %', SQLERRM; END;
  BEGIN DELETE FROM public.material_orders WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped material_orders: %', SQLERRM; END;
  BEGIN DELETE FROM public.proposals WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped proposals: %', SQLERRM; END;
  BEGIN DELETE FROM public.documents WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped documents: %', SQLERRM; END;
  BEGIN DELETE FROM public.supplements WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped supplements: %', SQLERRM; END;
  BEGIN DELETE FROM public.lead_photos WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped lead_photos: %', SQLERRM; END;
  BEGIN DELETE FROM public.field_uploads WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped field_uploads: %', SQLERRM; END;
  BEGIN DELETE FROM public.commissions WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped commissions: %', SQLERRM; END;
  BEGIN DELETE FROM public.crew_assignments WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped crew_assignments: %', SQLERRM; END;
  BEGIN DELETE FROM public.crews WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped crews: %', SQLERRM; END;
  BEGIN DELETE FROM public.marketing_content WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped marketing_content: %', SQLERRM; END;
  BEGIN DELETE FROM public.marketing_campaigns WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped marketing_campaigns: %', SQLERRM; END;
  BEGIN DELETE FROM public.marketing_contacts WHERE company_id = _company; EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped marketing_contacts: %', SQLERRM; END;
  DELETE FROM public.crm_state WHERE company_id = _company OR id = _company::text;
  INSERT INTO public.sandbox_events (user_id, company_id, event) VALUES (auth.uid(), _company, 'reset');
END $function$;
REVOKE EXECUTE ON FUNCTION public.reset_sandbox_company(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_sandbox_company(uuid) TO authenticated, service_role;