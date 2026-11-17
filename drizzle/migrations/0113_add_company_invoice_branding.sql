CREATE TABLE public.company_branding (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  logo_path text,
  logo_name text,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_branding TO authenticated;
GRANT ALL ON public.company_branding TO service_role;
ALTER TABLE public.company_branding ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read company branding" ON public.company_branding FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY "accounting managers add company branding" ON public.company_branding FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id, 'accounting', 'manage'));
CREATE POLICY "accounting managers edit company branding" ON public.company_branding FOR UPDATE TO authenticated USING (public.has_perm(company_id, 'accounting', 'manage')) WITH CHECK (public.has_perm(company_id, 'accounting', 'manage'));
CREATE POLICY "accounting managers delete company branding" ON public.company_branding FOR DELETE TO authenticated USING (public.has_perm(company_id, 'accounting', 'manage'));

CREATE POLICY "accounting managers upload invoice branding" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'company-branding' AND public.has_perm(((storage.foldername(name))[1])::uuid, 'accounting', 'manage'));
CREATE POLICY "accounting managers update invoice branding" ON storage.objects FOR UPDATE TO authenticated USING (
  bucket_id = 'company-branding' AND public.has_perm(((storage.foldername(name))[1])::uuid, 'accounting', 'manage')) WITH CHECK (
  bucket_id = 'company-branding' AND public.has_perm(((storage.foldername(name))[1])::uuid, 'accounting', 'manage'));
CREATE POLICY "members read invoice branding" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'company-branding' AND public.is_member(((storage.foldername(name))[1])::uuid));
CREATE POLICY "accounting managers delete invoice branding" ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id = 'company-branding' AND public.has_perm(((storage.foldername(name))[1])::uuid, 'accounting', 'manage'));