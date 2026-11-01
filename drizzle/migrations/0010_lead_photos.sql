CREATE TABLE public.lead_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_rec_id text NOT NULL,
  path text NOT NULL,
  name text NOT NULL DEFAULT '',
  folder text NOT NULL DEFAULT 'General',
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lead_photos_lead ON public.lead_photos(company_id, lead_rec_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_photos TO authenticated;
GRANT ALL ON public.lead_photos TO service_role;
ALTER TABLE public.lead_photos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "lead viewers see photos" ON public.lead_photos FOR SELECT TO authenticated USING (public.has_perm(company_id,'leads','view'));
CREATE POLICY "lead editors add photos" ON public.lead_photos FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'leads','edit'));
CREATE POLICY "lead editors edit photos" ON public.lead_photos FOR UPDATE TO authenticated USING (public.has_perm(company_id,'leads','edit')) WITH CHECK (public.has_perm(company_id,'leads','edit'));
CREATE POLICY "lead editors delete photos" ON public.lead_photos FOR DELETE TO authenticated USING (public.has_perm(company_id,'leads','edit'));
CREATE POLICY "lead editors delete field photos" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'field-photos' AND public.has_perm(((storage.foldername(name))[1])::uuid,'leads','edit'));