ALTER TABLE public.companies ADD COLUMN kind text NOT NULL DEFAULT 'contractor';
ALTER TABLE public.companies ADD CONSTRAINT companies_kind_check CHECK (kind IN ('contractor','internal_sales'));
CREATE UNIQUE INDEX companies_one_internal_sales ON public.companies (kind) WHERE kind = 'internal_sales';
COMMENT ON COLUMN public.companies.kind IS 'Server-controlled workspace type. internal_sales = Storm Buddy own B2B sales workspace; set only by open_internal_sales_crm().';

CREATE OR REPLACE FUNCTION public.is_internal_sales_company(_company uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT COALESCE((SELECT kind = 'internal_sales' FROM public.companies WHERE id = _company), false) $$;
REVOKE ALL ON FUNCTION public.is_internal_sales_company(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_internal_sales_company(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.company_kind_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.kind <> 'contractor' AND COALESCE(current_setting('app.internal_sales_provision', true), '') <> 'on' THEN
      RAISE EXCEPTION 'This workspace type can only be created by the platform administrator action';
    END IF;
  ELSIF NEW.kind IS DISTINCT FROM OLD.kind THEN
    RAISE EXCEPTION 'A workspace type cannot be changed';
  END IF;
  IF NEW.kind = 'internal_sales' AND NEW.is_sandbox THEN
    RAISE EXCEPTION 'The internal sales workspace cannot be a sandbox';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER companies_kind_guard BEFORE INSERT OR UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.company_kind_guard();

CREATE OR REPLACE FUNCTION public.open_internal_sales_crm(_create boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE cid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Super admin required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('internal-sales-crm'));
  SELECT id INTO cid FROM public.companies WHERE kind = 'internal_sales';
  IF cid IS NULL THEN
    IF NOT COALESCE(_create, false) THEN RETURN NULL; END IF;
    PERFORM set_config('app.internal_sales_provision', 'on', true);
    INSERT INTO public.companies(name, created_by, kind)
      VALUES ('Storm Buddy Internal Sales', auth.uid(), 'internal_sales') RETURNING id INTO cid;
    PERFORM set_config('app.internal_sales_provision', 'off', true);
    INSERT INTO public.platform_admin_audit(actor, action, details)
      VALUES (auth.uid(), 'internal_sales_workspace_created', jsonb_build_object('company_id', cid));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = cid AND user_id = auth.uid()) THEN
    INSERT INTO public.company_members(company_id, user_id, role) VALUES (cid, auth.uid(), 'owner');
    INSERT INTO public.platform_admin_audit(actor, action, target_user, details)
      VALUES (auth.uid(), 'internal_sales_workspace_joined', auth.uid(), jsonb_build_object('company_id', cid, 'role', 'owner'));
  END IF;
  RETURN cid;
END $$;
REVOKE ALL ON FUNCTION public.open_internal_sales_crm(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_internal_sales_crm(boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.internal_sales_no_homeowner_effects()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF public.is_internal_sales_company(NEW.company_id) THEN
    RAISE EXCEPTION 'Business prospects in the internal sales workspace cannot be monitored or invited as homeowners';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER internal_sales_no_monitoring BEFORE INSERT ON public.monitored_properties
  FOR EACH ROW EXECUTE FUNCTION public.internal_sales_no_homeowner_effects();
CREATE TRIGGER internal_sales_no_monitoring_consent BEFORE INSERT ON public.property_monitoring_consents
  FOR EACH ROW EXECUTE FUNCTION public.internal_sales_no_homeowner_effects();
CREATE TRIGGER internal_sales_no_homeowner_invite BEFORE INSERT ON public.homeowner_links
  FOR EACH ROW EXECUTE FUNCTION public.internal_sales_no_homeowner_effects();