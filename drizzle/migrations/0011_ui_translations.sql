CREATE TABLE public.ui_translations (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lang text NOT NULL,
  src text NOT NULL,
  out text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, lang, src)
);
GRANT SELECT, INSERT ON public.ui_translations TO authenticated;
GRANT ALL ON public.ui_translations TO service_role;
ALTER TABLE public.ui_translations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read translations" ON public.ui_translations FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY "members add translations" ON public.ui_translations FOR INSERT TO authenticated WITH CHECK (public.is_member(company_id));