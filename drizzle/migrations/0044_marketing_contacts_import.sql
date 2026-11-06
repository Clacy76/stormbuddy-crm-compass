-- Permission-attested marketing contact imports. No purchased/scraped lists:
-- every import row records who attested permission and when.
CREATE TABLE public.marketing_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  email text NOT NULL,
  name text,
  source text NOT NULL DEFAULT 'import',
  attested_by uuid NOT NULL,
  attested_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, email)
);
GRANT SELECT, INSERT, DELETE ON public.marketing_contacts TO authenticated;
GRANT ALL ON public.marketing_contacts TO service_role;
ALTER TABLE public.marketing_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contacts read" ON public.marketing_contacts FOR SELECT TO authenticated USING (public.has_perm(company_id, 'campaigns', 'view'));
CREATE POLICY "contacts write" ON public.marketing_contacts FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id, 'campaigns', 'edit') AND attested_by = auth.uid());
CREATE POLICY "contacts delete" ON public.marketing_contacts FOR DELETE TO authenticated USING (public.has_perm(company_id, 'campaigns', 'edit'));
