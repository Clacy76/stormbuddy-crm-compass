CREATE TABLE public.integration_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kind text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  key_hint text NOT NULL,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  last_used_at timestamptz
);
CREATE TABLE public.field_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  source text NOT NULL DEFAULT 'buddyscope',
  external_id text,
  address text NOT NULL,
  lead_rec_id text,
  photos text[] NOT NULL DEFAULT '{}',
  measurements jsonb NOT NULL DEFAULT '{}'::jsonb,
  estimate_total numeric,
  report_url text,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, source, external_id)
);
GRANT SELECT, INSERT, UPDATE ON public.integration_keys TO authenticated;
GRANT ALL ON public.integration_keys TO service_role;
GRANT SELECT, UPDATE ON public.field_uploads TO authenticated;
GRANT ALL ON public.field_uploads TO service_role;
ALTER TABLE public.integration_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_uploads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins see keys" ON public.integration_keys FOR SELECT TO authenticated USING (public.has_perm(company_id,'integrations','manage'));
CREATE POLICY "admins add keys" ON public.integration_keys FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'integrations','manage') AND created_by = auth.uid());
CREATE POLICY "admins revoke keys" ON public.integration_keys FOR UPDATE TO authenticated USING (public.has_perm(company_id,'integrations','manage')) WITH CHECK (public.has_perm(company_id,'integrations','manage'));
CREATE POLICY "members with lead access see uploads" ON public.field_uploads FOR SELECT TO authenticated USING (public.has_perm(company_id,'leads','view'));
CREATE POLICY "lead editors link uploads" ON public.field_uploads FOR UPDATE TO authenticated USING (public.has_perm(company_id,'leads','edit')) WITH CHECK (public.has_perm(company_id,'leads','edit'));
CREATE POLICY "members read field photos" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'field-photos' AND public.has_perm(((storage.foldername(name))[1])::uuid,'leads','view'));