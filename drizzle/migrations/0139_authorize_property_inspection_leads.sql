CREATE OR REPLACE FUNCTION public.health_report_lead_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _lead_id text;
  _lead record;
BEGIN
  IF NEW.kind <> 'health_reports' THEN
    RETURN NEW;
  END IF;

  _lead_id := nullif(NEW.data->>'leadId', '');
  IF _lead_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT r.owner_id, r.assignees, r.data
    INTO _lead
    FROM public.crm_records r
   WHERE r.company_id = NEW.company_id
     AND r.kind = 'leads'
     AND r.rec_id = _lead_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Property Inspection lead must belong to the same company';
  END IF;

  IF auth.uid() IS NOT NULL
     AND NOT public.row_allowed(NEW.company_id, 'leads', 'view', _lead.owner_id, _lead.assignees) THEN
    RAISE EXCEPTION 'You are not authorized to attach an inspection to this lead';
  END IF;

  NEW.data := NEW.data || jsonb_build_object(
    'leadId', _lead_id,
    'customer', _lead.data->>'name',
    'address', _lead.data->>'address'
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.health_report_lead_guard() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.health_report_lead_guard() TO authenticated, service_role;

CREATE TRIGGER health_report_lead_guard
BEFORE INSERT OR UPDATE OF company_id, kind, data ON public.crm_records
FOR EACH ROW EXECUTE FUNCTION public.health_report_lead_guard();