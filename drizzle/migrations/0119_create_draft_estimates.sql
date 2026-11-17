CREATE TABLE public.estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_rec_id text NOT NULL,
  job_rec_id text,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  title text NOT NULL DEFAULT 'Estimate',
  status text NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
  details jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.estimates TO authenticated;
GRANT ALL ON public.estimates TO service_role;

ALTER TABLE public.estimates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "view allowed estimates" ON public.estimates
  FOR SELECT TO authenticated
  USING (public.row_allowed(company_id, 'proposals', 'view', created_by, '{}'));
CREATE POLICY "create allowed estimates" ON public.estimates
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.row_allowed(company_id, 'proposals', 'create', created_by, '{}'));
CREATE POLICY "edit allowed estimates" ON public.estimates
  FOR UPDATE TO authenticated
  USING (public.row_allowed(company_id, 'proposals', 'edit', created_by, '{}'))
  WITH CHECK (public.row_allowed(company_id, 'proposals', 'edit', created_by, '{}'));
CREATE POLICY "delete allowed estimates" ON public.estimates
  FOR DELETE TO authenticated
  USING (public.row_allowed(company_id, 'proposals', 'delete', created_by, '{}'));

CREATE INDEX estimates_company_created_idx ON public.estimates(company_id, created_at DESC);
CREATE INDEX estimates_lead_idx ON public.estimates(company_id, lead_rec_id);

CREATE FUNCTION public.estimate_record_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.company_id IS DISTINCT FROM OLD.company_id OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.lead_rec_id IS DISTINCT FROM OLD.lead_rec_id) THEN
    RAISE EXCEPTION 'Estimate company, owner and lead cannot be changed';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.crm_records
    WHERE company_id = NEW.company_id AND id = NEW.lead_rec_id AND kind = 'leads'
  ) THEN
    RAISE EXCEPTION 'Estimate lead must belong to the same company';
  END IF;
  IF NEW.job_rec_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.crm_records
    WHERE company_id = NEW.company_id AND id = NEW.job_rec_id AND kind = 'jobs'
  ) THEN
    RAISE EXCEPTION 'Estimate job must belong to the same company';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER estimate_record_guard
BEFORE INSERT OR UPDATE ON public.estimates
FOR EACH ROW EXECUTE FUNCTION public.estimate_record_guard();

ALTER TABLE public.proposals
  ADD COLUMN source_estimate_id uuid REFERENCES public.estimates(id) ON DELETE SET NULL;

CREATE INDEX proposals_source_estimate_idx ON public.proposals(source_estimate_id);

CREATE FUNCTION public.proposal_estimate_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.source_estimate_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.estimates e
    WHERE e.id = NEW.source_estimate_id
      AND e.company_id = NEW.company_id
      AND e.lead_rec_id = NEW.lead_rec_id
  ) THEN
    RAISE EXCEPTION 'Source estimate must belong to the same company and lead';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER proposal_estimate_guard
BEFORE INSERT OR UPDATE OF source_estimate_id ON public.proposals
FOR EACH ROW EXECUTE FUNCTION public.proposal_estimate_guard();