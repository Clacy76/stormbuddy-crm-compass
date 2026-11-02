CREATE TABLE public.company_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  doc_type text NOT NULL DEFAULT 'contract',
  body text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT 'pasted',
  file_path text,
  file_name text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_templates TO authenticated;
GRANT ALL ON public.company_templates TO service_role;
ALTER TABLE public.company_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read templates" ON public.company_templates FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY "owners add templates" ON public.company_templates FOR INSERT TO authenticated WITH CHECK (public.has_company_role(company_id, ARRAY['owner']));
CREATE POLICY "owners edit templates" ON public.company_templates FOR UPDATE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner'])) WITH CHECK (public.has_company_role(company_id, ARRAY['owner']));
CREATE POLICY "owners delete templates" ON public.company_templates FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner']));

CREATE POLICY "owners upload template files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'templates' AND public.has_company_role(((storage.foldername(name))[1])::uuid, ARRAY['owner']));
CREATE POLICY "members read template files" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'templates' AND public.is_member(((storage.foldername(name))[1])::uuid));
CREATE POLICY "owners delete template files" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'templates' AND public.has_company_role(((storage.foldername(name))[1])::uuid, ARRAY['owner']));