CREATE TABLE public.supplements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  order_no text NOT NULL UNIQUE DEFAULT ('SUP-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  job_rec_id text,
  customer text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  carrier text NOT NULL DEFAULT '',
  claim_number text NOT NULL DEFAULT '',
  loss_date date,
  adjuster_email text NOT NULL DEFAULT '',
  carrier_estimate_text text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  report jsonb,
  item_decisions jsonb NOT NULL DEFAULT '{}',
  attested boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'Draft',
  carrier_amount numeric,
  requested_amount numeric,
  approved_amount numeric,
  approval_note text NOT NULL DEFAULT '',
  price_cents integer NOT NULL DEFAULT 12500,
  paid boolean NOT NULL DEFAULT false,
  history jsonb NOT NULL DEFAULT '[]',
  created_by uuid NOT NULL DEFAULT auth.uid(),
  assigned_to uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.supplements TO authenticated;
GRANT ALL ON public.supplements TO service_role;
ALTER TABLE public.supplements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members view supplements" ON public.supplements FOR SELECT TO authenticated USING (public.has_perm(company_id, 'jobs', 'view'));
CREATE POLICY "members add supplements" ON public.supplements FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id, 'jobs', 'edit') AND created_by = auth.uid());
CREATE POLICY "members edit supplements" ON public.supplements FOR UPDATE TO authenticated USING (public.has_perm(company_id, 'jobs', 'edit')) WITH CHECK (public.has_perm(company_id, 'jobs', 'edit'));
CREATE POLICY "managers delete supplements" ON public.supplements FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','office']));
-- An approved amount needs a documented approval; price and paid flag are never set from the browser.
CREATE OR REPLACE FUNCTION public.supplements_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.approved_amount IS NOT NULL AND length(trim(NEW.approval_note)) = 0 THEN
    RAISE EXCEPTION 'Record how the approval was documented before entering an approved amount';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.price_cents := OLD.price_cents; NEW.paid := OLD.paid; NEW.order_no := OLD.order_no; NEW.company_id := OLD.company_id; NEW.created_by := OLD.created_by;
  ELSE
    NEW.price_cents := 12500; NEW.paid := false;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER supplements_guard BEFORE INSERT OR UPDATE ON public.supplements FOR EACH ROW EXECUTE FUNCTION public.supplements_guard();