CREATE TABLE public.stormy_avatar_prefs (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  avatar text NOT NULL CHECK (avatar IN ('classic','tornado','superhero','lightning','vortex')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stormy_avatar_prefs TO authenticated;
GRANT ALL ON public.stormy_avatar_prefs TO service_role;
ALTER TABLE public.stormy_avatar_prefs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own avatar read" ON public.stormy_avatar_prefs FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.is_member(company_id));
CREATE POLICY "own avatar insert" ON public.stormy_avatar_prefs FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.is_member(company_id));
CREATE POLICY "own avatar update" ON public.stormy_avatar_prefs FOR UPDATE TO authenticated USING (user_id = auth.uid() AND public.is_member(company_id)) WITH CHECK (user_id = auth.uid() AND public.is_member(company_id));
CREATE POLICY "own avatar delete" ON public.stormy_avatar_prefs FOR DELETE TO authenticated USING (user_id = auth.uid() AND public.is_member(company_id));

CREATE TABLE public.stormy_avatar_defaults (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  avatar text NOT NULL CHECK (avatar IN ('classic','tornado','superhero','lightning','vortex')),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stormy_avatar_defaults TO authenticated;
GRANT ALL ON public.stormy_avatar_defaults TO service_role;
ALTER TABLE public.stormy_avatar_defaults ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read default" ON public.stormy_avatar_defaults FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY "admins insert default" ON public.stormy_avatar_defaults FOR INSERT TO authenticated WITH CHECK (public.has_company_role(company_id, ARRAY['owner','office']));
CREATE POLICY "admins update default" ON public.stormy_avatar_defaults FOR UPDATE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','office'])) WITH CHECK (public.has_company_role(company_id, ARRAY['owner','office']));
CREATE POLICY "admins delete default" ON public.stormy_avatar_defaults FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','office']));