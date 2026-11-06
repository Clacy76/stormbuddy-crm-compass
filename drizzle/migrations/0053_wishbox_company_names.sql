CREATE OR REPLACE FUNCTION public.wishbox_companies() RETURNS TABLE(id uuid, name text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT c.id, c.name FROM public.companies c WHERE public.is_super_admin() AND EXISTS(SELECT 1 FROM public.wishes w WHERE w.company_id = c.id) $$;
REVOKE ALL ON FUNCTION public.wishbox_companies() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wishbox_companies() TO authenticated;