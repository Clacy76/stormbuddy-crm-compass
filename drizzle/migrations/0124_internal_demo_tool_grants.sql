CREATE TABLE public.internal_tool_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'owner_internal' CHECK (kind = 'owner_internal'),
  scope text[] NOT NULL DEFAULT ARRAY['all_tools'],
  reason text NOT NULL CHECK (length(trim(reason)) >= 10),
  granted_by uuid NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid,
  revoke_reason text
);
CREATE UNIQUE INDEX internal_tool_grants_one_active_per_partner ON public.internal_tool_grants(company_id,user_id) WHERE revoked_at IS NULL;
GRANT SELECT ON public.internal_tool_grants TO authenticated;
GRANT ALL ON public.internal_tool_grants TO service_role;
ALTER TABLE public.internal_tool_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members and super admins read internal tool grants" ON public.internal_tool_grants FOR SELECT TO authenticated
  USING (public.is_member(company_id) OR public.is_super_admin());

CREATE OR REPLACE FUNCTION public.has_internal_tool_access(_company uuid, _tool text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.account_operational(_company)
    AND public.is_member(_company)
    AND EXISTS (
      SELECT 1 FROM public.internal_tool_grants g
      WHERE g.company_id = _company AND g.user_id = auth.uid() AND g.kind = 'owner_internal'
        AND g.revoked_at IS NULL AND (g.scope @> ARRAY['all_tools'] OR g.scope @> ARRAY[_tool])
    );
$$;
REVOKE ALL ON FUNCTION public.has_internal_tool_access(uuid,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.has_internal_tool_access(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.grant_internal_demo_partner(_company uuid, _user uuid, _reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _grant uuid; _account auth.users;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only a platform super-admin can grant internal demo access'; END IF;
  IF NOT public.has_company_role(_company, ARRAY['owner']) THEN RAISE EXCEPTION 'You must own this company to grant a demo partner'; END IF;
  IF public.is_sandbox_company(_company) THEN RAISE EXCEPTION 'Supplier sandboxes cannot receive internal demo grants'; END IF;
  IF NOT public.account_operational(_company) THEN RAISE EXCEPTION 'Company access is disabled'; END IF;
  IF length(trim(coalesce(_reason,''))) < 10 THEN RAISE EXCEPTION 'Give a reason of at least 10 characters'; END IF;
  SELECT * INTO _account FROM auth.users WHERE id = _user AND email_confirmed_at IS NOT NULL;
  IF _account.id IS NULL THEN RAISE EXCEPTION 'The partner must be an existing confirmed CRM account'; END IF;
  INSERT INTO public.company_members(company_id,user_id,role) VALUES (_company,_user,'owner')
    ON CONFLICT (company_id,user_id) DO UPDATE SET role = 'owner';
  INSERT INTO public.internal_tool_grants(company_id,user_id,reason,granted_by)
    VALUES (_company,_user,trim(_reason),auth.uid()) RETURNING id INTO _grant;
  INSERT INTO public.access_audit(company_id,actor,action,detail) VALUES
    (_company,auth.uid(),'internal_demo_partner.granted',jsonb_build_object('partner_user_id',_user,'company_role','owner','scope','all_internal_tools','external_actions','unchanged')::text);
  RETURN _grant;
END $$;
REVOKE ALL ON FUNCTION public.grant_internal_demo_partner(uuid,uuid,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.grant_internal_demo_partner(uuid,uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_internal_tool_grant(_grant uuid, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _company uuid;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only a platform super-admin can revoke internal demo access'; END IF;
  UPDATE public.internal_tool_grants SET revoked_at=now(),revoked_by=auth.uid(),revoke_reason=nullif(trim(coalesce(_reason,'')),'')
    WHERE id=_grant AND revoked_at IS NULL RETURNING company_id INTO _company;
  IF _company IS NULL OR NOT public.has_company_role(_company,ARRAY['owner']) THEN RAISE EXCEPTION 'Grant not found or company owner access required'; END IF;
  INSERT INTO public.access_audit(company_id,actor,action,detail) VALUES (_company,auth.uid(),'internal_demo_partner.revoked',jsonb_build_object('grant_id',_grant,'reason',_reason)::text);
END $$;
REVOKE ALL ON FUNCTION public.revoke_internal_tool_grant(uuid,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.revoke_internal_tool_grant(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reserve_marketing_ai(_company uuid,_request uuid,_kind text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.marketing_addon_entitlements; count_used int; run_id uuid; lim int; internal_demo boolean;
BEGIN
 IF NOT public.has_perm(_company,'campaigns','edit') THEN RAISE EXCEPTION 'Marketing edit permission required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(_company::text));
 internal_demo := public.has_internal_tool_access(_company,'marketing');
 SELECT * INTO e FROM public.marketing_addon_entitlements WHERE company_id=_company;
 IF NOT internal_demo AND (e.status IS DISTINCT FROM 'active' OR e.environment IS DISTINCT FROM 'live' OR e.verified_event_id IS NULL OR e.paid_through IS NULL OR e.paid_through<=now()) THEN RAISE EXCEPTION 'Verified active Stormy Marketing add-on or an owner-internal demo grant required; no charge or AI run started'; END IF;
 IF _kind='blog' AND NOT internal_demo THEN
  lim:=CASE e.package WHEN 'starter' THEN 2 WHEN 'pro' THEN 4 ELSE NULL END;
  IF lim IS NULL THEN RAISE EXCEPTION 'Growth blog allowance requires owner configuration'; END IF;
  SELECT count(*) INTO count_used FROM public.marketing_ai_runs WHERE company_id=_company AND kind='blog' AND state IN ('reserved','completed','unknown') AND created_at>=date_trunc('month',now());
  IF count_used>=lim THEN RAISE EXCEPTION 'Monthly blog draft allowance reached'; END IF;
 END IF;
 INSERT INTO public.marketing_ai_runs(company_id,actor,request_key,kind) VALUES(_company,auth.uid(),_request,_kind) RETURNING id INTO run_id;
 RETURN run_id;
END $$;
REVOKE ALL ON FUNCTION public.reserve_marketing_ai(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reserve_marketing_ai(uuid,uuid,text) TO authenticated;