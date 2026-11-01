ALTER TABLE public.homeowner_links ADD COLUMN company_name text NOT NULL DEFAULT '';
CREATE OR REPLACE FUNCTION public.set_homeowner_company_name() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN SELECT name INTO NEW.company_name FROM public.companies WHERE id = NEW.company_id; RETURN NEW; END $$;
CREATE TRIGGER homeowner_links_company_name BEFORE INSERT ON public.homeowner_links FOR EACH ROW EXECUTE FUNCTION public.set_homeowner_company_name();