ALTER TABLE public.roof_measurements ADD COLUMN IF NOT EXISTS solar jsonb;
CREATE TABLE public.exterior_measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_rec_id text NOT NULL,
  roof_measurement_id uuid REFERENCES public.roof_measurements(id) ON DELETE SET NULL,
  structure text NOT NULL DEFAULT 'Main house',
  kind text NOT NULL CHECK (kind IN ('siding','wall','roof_lines','solar')),
  inputs jsonb NOT NULL DEFAULT '{}'::jsonb,
  results jsonb NOT NULL DEFAULT '{}'::jsonb,
  source text NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exterior_measurements_lead ON public.exterior_measurements(company_id, lead_rec_id, created_at DESC);
GRANT SELECT, DELETE ON public.exterior_measurements TO authenticated;
GRANT ALL ON public.exterior_measurements TO service_role;
ALTER TABLE public.exterior_measurements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "lead viewers see exterior measurements" ON public.exterior_measurements FOR SELECT TO authenticated USING (public.has_perm(company_id, 'leads', 'view'));
CREATE POLICY "lead editors delete exterior measurements" ON public.exterior_measurements FOR DELETE TO authenticated USING (public.has_perm(company_id, 'leads', 'edit'));
CREATE POLICY suspended_tenant_guard ON public.exterior_measurements AS RESTRICTIVE FOR ALL TO authenticated USING (public.account_operational(company_id)) WITH CHECK (public.account_operational(company_id));