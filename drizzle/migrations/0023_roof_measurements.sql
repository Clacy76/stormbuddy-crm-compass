CREATE TABLE public.roof_measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_rec_id text,
  address text NOT NULL,
  status text NOT NULL DEFAULT 'done',
  sqft numeric, squares numeric, squares_waste numeric, waste_pct numeric NOT NULL DEFAULT 10,
  pitch_degrees numeric, facets int, flat_pct int, imagery_date text, lat double precision, lng double precision,
  message text,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX roof_measurements_company_idx ON public.roof_measurements(company_id, created_at DESC);
GRANT SELECT ON public.roof_measurements TO authenticated;
GRANT ALL ON public.roof_measurements TO service_role;
ALTER TABLE public.roof_measurements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members view measurements" ON public.roof_measurements FOR SELECT TO authenticated USING (public.has_perm(company_id, 'leads', 'view'));