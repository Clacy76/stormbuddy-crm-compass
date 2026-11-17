CREATE OR REPLACE FUNCTION public.estimate_record_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  lead_owner uuid;
  lead_assignees uuid[];
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.company_id IS DISTINCT FROM OLD.company_id OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.lead_rec_id IS DISTINCT FROM OLD.lead_rec_id) THEN
    RAISE EXCEPTION 'Estimate company, owner and lead cannot be changed';
  END IF;

  SELECT owner_id, assignees INTO lead_owner, lead_assignees
  FROM public.crm_records
  WHERE company_id = NEW.company_id AND rec_id = NEW.lead_rec_id AND kind = 'leads';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Estimate lead must belong to the same company';
  END IF;
  IF auth.uid() IS NOT NULL AND NOT public.row_allowed(NEW.company_id, 'leads', 'view', lead_owner, lead_assignees) THEN
    RAISE EXCEPTION 'Estimate lead is outside your permitted access';
  END IF;

  IF NEW.job_rec_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.crm_records
    WHERE company_id = NEW.company_id AND rec_id = NEW.job_rec_id AND kind = 'jobs'
  ) THEN
    RAISE EXCEPTION 'Estimate job must belong to the same company';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;