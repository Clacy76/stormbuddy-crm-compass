ALTER TABLE public.crews
  ADD COLUMN categories text[] NOT NULL DEFAULT '{}',
  ADD COLUMN source text NOT NULL DEFAULT 'manual',
  ADD COLUMN source_id text,
  ADD COLUMN marketplace jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN notes text NOT NULL DEFAULT '',
  ADD COLUMN preferred boolean NOT NULL DEFAULT false,
  ADD COLUMN active boolean NOT NULL DEFAULT true,
  ADD COLUMN website text NOT NULL DEFAULT '',
  ADD COLUMN license_info text NOT NULL DEFAULT '',
  ADD COLUMN insurance_info text NOT NULL DEFAULT '',
  ADD COLUMN credentials_verified boolean NOT NULL DEFAULT false;
ALTER TABLE public.crews ALTER COLUMN email SET DEFAULT '';
ALTER TABLE public.crews DROP CONSTRAINT crews_company_id_email_key;
CREATE UNIQUE INDEX crews_company_email_uniq ON public.crews (company_id, lower(email)) WHERE email <> '';
CREATE UNIQUE INDEX crews_company_source_uniq ON public.crews (company_id, source, source_id) WHERE source_id IS NOT NULL;
COMMENT ON TABLE public.crews IS 'Company vendor directory (My Vendors): labor crews, subcontractors, suppliers, etc. marketplace = Trade Connect-owned fields; notes/preferred/active are private to the company.';

INSERT INTO public.crews (company_id, name, leader, email, phone, trade, categories, source, source_id)
SELECT r.company_id, coalesce(r.data->>'name','Vendor'), coalesce(r.data->>'contact',''), lower(coalesce(r.data->>'email','')), coalesce(r.data->>'phone',''),
       coalesce(r.data->>'category',''), ARRAY['Specialty subcontractor'], 'legacy', r.rec_id
FROM public.crm_records r
WHERE r.kind = 'vendors'
  AND NOT EXISTS (SELECT 1 FROM public.crews c WHERE c.company_id = r.company_id AND ((c.source = 'legacy' AND c.source_id = r.rec_id) OR (coalesce(r.data->>'email','') <> '' AND lower(c.email) = lower(r.data->>'email'))));