CREATE TABLE public.platform_roles (user_id uuid PRIMARY KEY, role text NOT NULL CHECK (role IN ('super_admin','partner')), granted_at timestamptz NOT NULL DEFAULT now(), granted_by uuid);
GRANT SELECT ON public.platform_roles TO authenticated;
GRANT ALL ON public.platform_roles TO service_role;
ALTER TABLE public.platform_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own platform role" ON public.platform_roles FOR SELECT TO authenticated USING (user_id=auth.uid());
CREATE TABLE public.platform_admin_audit (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL, action text NOT NULL, target_user uuid, at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.platform_admin_audit TO authenticated;
GRANT ALL ON public.platform_admin_audit TO service_role;
ALTER TABLE public.platform_admin_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Super admin audit read" ON public.platform_admin_audit FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.platform_roles WHERE user_id=auth.uid() AND role='super_admin'));
CREATE FUNCTION public.manage_platform_access(_email text,_role text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE target uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(91427001);
 IF NOT EXISTS(SELECT 1 FROM public.platform_roles WHERE user_id=auth.uid() AND role='super_admin') THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF _role NOT IN ('super_admin','partner','revoke') THEN RAISE EXCEPTION 'Invalid role'; END IF;
 SELECT id INTO target FROM auth.users WHERE lower(email)=lower(trim(_email)) AND email_confirmed_at IS NOT NULL;
 IF target IS NULL THEN RAISE EXCEPTION 'A verified existing login is required'; END IF;
 IF EXISTS(SELECT 1 FROM public.platform_roles WHERE user_id=target AND role='super_admin') AND _role<>'super_admin' AND (SELECT count(*) FROM public.platform_roles WHERE role='super_admin')<=1 THEN RAISE EXCEPTION 'Cannot remove the last super admin'; END IF;
 IF _role='revoke' THEN DELETE FROM public.platform_roles WHERE user_id=target; ELSE INSERT INTO public.platform_roles(user_id,role,granted_by) VALUES(target,_role,auth.uid()) ON CONFLICT(user_id) DO UPDATE SET role=excluded.role,granted_by=excluded.granted_by,granted_at=now(); END IF;
 INSERT INTO public.platform_admin_audit(actor,action,target_user) VALUES(auth.uid(),'access:'||_role,target);
END $$;
REVOKE ALL ON FUNCTION public.manage_platform_access(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.manage_platform_access(text,text) TO authenticated;