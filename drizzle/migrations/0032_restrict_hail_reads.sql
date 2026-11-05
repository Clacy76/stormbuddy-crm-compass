CREATE OR REPLACE FUNCTION public.has_app_access()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.company_members WHERE user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.homeowner_links WHERE homeowner_id = auth.uid() AND revoked_at IS NULL)
$$;
DROP POLICY IF EXISTS "Signed-in users read public hail data" ON public.hail_tiles;
DROP POLICY IF EXISTS "Signed-in users read hail ingest status" ON public.hail_ingest;
DROP POLICY IF EXISTS "Signed-in users read live hail" ON public.hail_live;
CREATE POLICY "App users read hail tiles" ON public.hail_tiles FOR SELECT TO authenticated USING (public.has_app_access());
CREATE POLICY "App users read hail ingest status" ON public.hail_ingest FOR SELECT TO authenticated USING (public.has_app_access());
CREATE POLICY "App users read live hail" ON public.hail_live FOR SELECT TO authenticated USING (public.has_app_access());