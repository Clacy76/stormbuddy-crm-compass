CREATE OR REPLACE FUNCTION public.qxo_demo_sales_permissions(_company uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
  INSERT INTO public.role_permissions(company_id,role,area,action,scope)
  SELECT _company,'sales',v.area,v.action,v.scope FROM (VALUES
    ('purchasing','view','company'),('purchasing','create','company'),('purchasing','edit','company'),('purchasing','export','company'),
    ('jobs','view','own'),('jobs','create','own'),('jobs','edit','own'),('jobs','export','own'),
    ('vendors','view','company'),('vendors','create','company'),('vendors','edit','company')
  ) AS v(area,action,scope)
  ON CONFLICT(company_id,role,area,action) DO UPDATE SET scope=EXCLUDED.scope;
$$;
REVOKE ALL ON FUNCTION public.qxo_demo_sales_permissions(uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qxo_demo_sales_permissions(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.complete_qxo_enrollment() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE em text; confirmed timestamptz; d text; cid uuid; existing record; s public.qxo_enrollment_settings;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please verify your email first'; END IF;
  SELECT email,email_confirmed_at INTO em,confirmed FROM auth.users WHERE id=auth.uid();
  IF em IS NULL OR confirmed IS NULL THEN RAISE EXCEPTION 'Verify your email before opening the demo'; END IF;
  d := public.qxo_email_domain(em);
  SELECT * INTO existing FROM public.sandbox_users WHERE user_id=auth.uid();
  IF existing.user_id IS NOT NULL THEN
    IF existing.partner='QXO' AND existing.enrollment_method='self_service' THEN
      IF NOT EXISTS (SELECT 1 FROM public.qxo_enrollment_settings WHERE partner='QXO' AND enabled)
         OR NOT EXISTS (SELECT 1 FROM public.qxo_enrollment_domains WHERE domain=existing.enrollment_domain AND active) THEN
        RAISE EXCEPTION 'This QXO demo enrollment is currently disabled';
      END IF;
    END IF;
    RETURN existing.company_id;
  END IF;
  SELECT * INTO s FROM public.qxo_enrollment_settings WHERE partner='QXO' FOR UPDATE;
  IF NOT s.enabled THEN RAISE EXCEPTION 'QXO enrollment is temporarily unavailable'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.qxo_enrollment_domains WHERE domain=d AND active) THEN RAISE EXCEPTION 'Verify with an approved QXO corporate email'; END IF;
  IF EXISTS (SELECT 1 FROM public.company_members WHERE user_id=auth.uid()) OR public.is_super_admin() OR EXISTS (SELECT 1 FROM public.platform_roles WHERE user_id=auth.uid()) THEN RAISE EXCEPTION 'Use a separate verified QXO login for the demo'; END IF;
  IF s.max_workspaces IS NOT NULL AND (SELECT count(*) FROM public.sandbox_users WHERE partner='QXO' AND enrollment_method='self_service')>=s.max_workspaces THEN RAISE EXCEPTION 'The QXO demo is at capacity'; END IF;
  INSERT INTO public.companies(name,created_by,is_sandbox) VALUES ('QXO Demo — '||split_part(em,'@',1),auth.uid(),true) RETURNING id INTO cid;
  INSERT INTO public.sandbox_users(user_id,company_id,rep_name,partner,via_partner_code,enrollment_method,enrollment_domain) VALUES (auth.uid(),cid,split_part(em,'@',1),'QXO',false,'self_service',d);
  INSERT INTO public.company_members(company_id,user_id,role) VALUES (cid,auth.uid(),'sales');
  PERFORM public.qxo_demo_sales_permissions(cid);
  INSERT INTO public.qxo_enrollment_events(email,domain,action,actor,company_id) VALUES (em,d,'workspace_created',auth.uid(),cid);
  RETURN cid;
END $$;
REVOKE ALL ON FUNCTION public.complete_qxo_enrollment() FROM public,anon;
GRANT EXECUTE ON FUNCTION public.complete_qxo_enrollment() TO authenticated;

-- Backfill only the new self-service QA/demo workspaces; ordinary sales roles are unchanged.
SELECT public.qxo_demo_sales_permissions(company_id) FROM public.sandbox_users WHERE partner='QXO' AND enrollment_method='self_service';