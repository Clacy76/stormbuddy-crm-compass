DROP POLICY IF EXISTS "authenticated read pricing" ON public.marketing_settings;
CREATE POLICY "app users read pricing" ON public.marketing_settings
  FOR SELECT TO authenticated USING (public.has_app_access());