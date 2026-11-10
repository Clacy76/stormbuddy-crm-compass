ALTER TABLE public.sandbox_users
  ADD COLUMN enrollment_method text NOT NULL DEFAULT 'invite' CHECK (enrollment_method IN ('invite','partner_code','self_service')),
  ADD COLUMN enrollment_domain text;
UPDATE public.sandbox_users SET enrollment_method = 'partner_code' WHERE via_partner_code;

CREATE TABLE public.qxo_enrollment_settings (
  partner text PRIMARY KEY CHECK (partner = 'QXO'),
  enabled boolean NOT NULL DEFAULT false,
  max_workspaces int CHECK (max_workspaces IS NULL OR max_workspaces BETWEEN 1 AND 10000),
  per_email_hour int NOT NULL DEFAULT 5 CHECK (per_email_hour BETWEEN 1 AND 100),
  per_domain_day int NOT NULL DEFAULT 100 CHECK (per_domain_day BETWEEN 1 AND 10000),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.qxo_enrollment_settings TO authenticated;
GRANT ALL ON public.qxo_enrollment_settings TO service_role;
ALTER TABLE public.qxo_enrollment_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin reads QXO enrollment settings" ON public.qxo_enrollment_settings FOR SELECT TO authenticated USING (public.is_super_admin());
INSERT INTO public.qxo_enrollment_settings(partner) VALUES ('QXO');

CREATE TABLE public.qxo_enrollment_domains (
  domain text PRIMARY KEY,
  active boolean NOT NULL DEFAULT true,
  approved_by uuid,
  approved_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.qxo_enrollment_domains TO authenticated;
GRANT ALL ON public.qxo_enrollment_domains TO service_role;
ALTER TABLE public.qxo_enrollment_domains ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin reads QXO enrollment domains" ON public.qxo_enrollment_domains FOR SELECT TO authenticated USING (public.is_super_admin());

CREATE TABLE public.qxo_enrollment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text,
  domain text,
  action text NOT NULL,
  actor uuid,
  company_id uuid,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX qxo_enrollment_events_rate ON public.qxo_enrollment_events(email, action, created_at);
CREATE INDEX qxo_enrollment_events_domain_rate ON public.qxo_enrollment_events(domain, action, created_at);
GRANT SELECT ON public.qxo_enrollment_events TO authenticated;
GRANT ALL ON public.qxo_enrollment_events TO service_role;
ALTER TABLE public.qxo_enrollment_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin reads QXO enrollment events" ON public.qxo_enrollment_events FOR SELECT TO authenticated USING (public.is_super_admin());

CREATE OR REPLACE FUNCTION public.qxo_email_domain(_email text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(split_part(btrim(_email), '@', 2))
$$;

CREATE OR REPLACE FUNCTION public.record_qxo_enrollment_event(_email text, _action text, _detail jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  INSERT INTO public.qxo_enrollment_events(email,domain,action,detail)
  VALUES (lower(btrim(_email)), public.qxo_email_domain(_email), _action, coalesce(_detail,'{}'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.record_qxo_enrollment_event(text,text,jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_qxo_enrollment_event(text,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.authorize_qxo_enrollment(_email text)
RETURNS TABLE(allowed boolean, domain text, message text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.qxo_enrollment_settings; em text := lower(btrim(_email)); d text := public.qxo_email_domain(_email); n int;
BEGIN
  SELECT * INTO s FROM public.qxo_enrollment_settings WHERE partner='QXO' FOR UPDATE;
  IF NOT s.enabled THEN
    INSERT INTO public.qxo_enrollment_events(email,domain,action) VALUES (em,d,'enrollment_disabled');
    RETURN QUERY SELECT false,d,'QXO enrollment is temporarily unavailable.'::text; RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.qxo_enrollment_domains x WHERE x.domain=d AND x.active) THEN
    INSERT INTO public.qxo_enrollment_events(email,domain,action) VALUES (em,d,'domain_rejected');
    RETURN QUERY SELECT false,d,'This email domain is not approved for QXO self-service.'::text; RETURN;
  END IF;
  SELECT count(*) INTO n FROM public.qxo_enrollment_events WHERE email=em AND action='request_accepted' AND created_at>now()-interval '1 hour';
  IF n>=s.per_email_hour THEN
    INSERT INTO public.qxo_enrollment_events(email,domain,action) VALUES (em,d,'email_rate_limited');
    RETURN QUERY SELECT false,d,'Too many verification emails were requested. Please try again later.'::text; RETURN;
  END IF;
  SELECT count(*) INTO n FROM public.qxo_enrollment_events WHERE domain=d AND action='request_accepted' AND created_at>now()-interval '1 day';
  IF n>=s.per_domain_day THEN
    INSERT INTO public.qxo_enrollment_events(email,domain,action) VALUES (em,d,'domain_rate_limited');
    RETURN QUERY SELECT false,d,'The daily enrollment limit was reached. Please try again tomorrow.'::text; RETURN;
  END IF;
  IF s.max_workspaces IS NOT NULL AND (SELECT count(*) FROM public.sandbox_users WHERE partner='QXO' AND enrollment_method='self_service')>=s.max_workspaces THEN
    INSERT INTO public.qxo_enrollment_events(email,domain,action) VALUES (em,d,'capacity_reached');
    RETURN QUERY SELECT false,d,'The QXO demo is at capacity. Please contact your StormBuddy partner manager.'::text; RETURN;
  END IF;
  INSERT INTO public.qxo_enrollment_events(email,domain,action) VALUES (em,d,'request_accepted');
  RETURN QUERY SELECT true,d,'Approved'::text;
END $$;
REVOKE ALL ON FUNCTION public.authorize_qxo_enrollment(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_qxo_enrollment(text) TO service_role;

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
  IF NOT EXISTS (SELECT 1 FROM public.qxo_enrollment_domains WHERE domain=d AND active) THEN
    RAISE EXCEPTION 'Verify with an approved QXO corporate email';
  END IF;
  IF EXISTS (SELECT 1 FROM public.company_members WHERE user_id=auth.uid())
     OR public.is_super_admin() OR EXISTS (SELECT 1 FROM public.platform_roles WHERE user_id=auth.uid()) THEN
    RAISE EXCEPTION 'Use a separate verified QXO login for the demo';
  END IF;
  IF s.max_workspaces IS NOT NULL AND (SELECT count(*) FROM public.sandbox_users WHERE partner='QXO' AND enrollment_method='self_service')>=s.max_workspaces THEN
    RAISE EXCEPTION 'The QXO demo is at capacity';
  END IF;
  INSERT INTO public.companies(name,created_by,is_sandbox) VALUES ('QXO Demo — '||split_part(em,'@',1),auth.uid(),true) RETURNING id INTO cid;
  INSERT INTO public.sandbox_users(user_id,company_id,rep_name,partner,via_partner_code,enrollment_method,enrollment_domain)
  VALUES (auth.uid(),cid,split_part(em,'@',1),'QXO',false,'self_service',d);
  INSERT INTO public.company_members(company_id,user_id,role) VALUES (cid,auth.uid(),'sales');
  INSERT INTO public.role_permissions(company_id,role,area,action,scope)
  SELECT cid,'sales','purchasing',a,'company' FROM unnest(ARRAY['view','create','edit','export']) a
  ON CONFLICT (company_id,role,area,action) DO UPDATE SET scope='company';
  INSERT INTO public.qxo_enrollment_events(email,domain,action,actor,company_id) VALUES (em,d,'workspace_created',auth.uid(),cid);
  RETURN cid;
END $$;
REVOKE ALL ON FUNCTION public.complete_qxo_enrollment() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.complete_qxo_enrollment() TO authenticated;

CREATE OR REPLACE FUNCTION public.configure_qxo_enrollment(_enabled boolean, _max int, _email_hour int, _domain_day int)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c uuid;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Super admin access required'; END IF;
  IF _max IS NOT NULL AND (_max<1 OR _max>10000) THEN RAISE EXCEPTION 'Workspace limit must be 1–10000 or blank'; END IF;
  IF _email_hour NOT BETWEEN 1 AND 100 OR _domain_day NOT BETWEEN 1 AND 10000 THEN RAISE EXCEPTION 'Rate limit outside allowed range'; END IF;
  UPDATE public.qxo_enrollment_settings SET enabled=_enabled,max_workspaces=_max,per_email_hour=_email_hour,per_domain_day=_domain_day,updated_by=auth.uid(),updated_at=now() WHERE partner='QXO';
  FOR c IN SELECT company_id FROM public.sandbox_users WHERE partner='QXO' AND enrollment_method='self_service' LOOP
    PERFORM public.set_platform_control(c,'account',_enabled,CASE WHEN _enabled THEN 'QXO self-service enrollment enabled' ELSE 'QXO self-service emergency stop' END);
  END LOOP;
  INSERT INTO public.qxo_enrollment_events(action,actor,detail) VALUES ('settings_changed',auth.uid(),jsonb_build_object('enabled',_enabled,'max_workspaces',_max,'per_email_hour',_email_hour,'per_domain_day',_domain_day));
END $$;
REVOKE ALL ON FUNCTION public.configure_qxo_enrollment(boolean,int,int,int) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.configure_qxo_enrollment(boolean,int,int,int) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_qxo_enrollment_domain(_domain text, _active boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d text := lower(btrim(_domain)); c uuid;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Super admin access required'; END IF;
  IF d !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$' THEN RAISE EXCEPTION 'Enter one exact domain, without wildcard, protocol or @'; END IF;
  INSERT INTO public.qxo_enrollment_domains(domain,active,approved_by,approved_at,revoked_at)
  VALUES (d,_active,auth.uid(),CASE WHEN _active THEN now() END,CASE WHEN _active THEN NULL ELSE now() END)
  ON CONFLICT(domain) DO UPDATE SET active=_active,approved_by=auth.uid(),approved_at=CASE WHEN _active THEN now() ELSE public.qxo_enrollment_domains.approved_at END,revoked_at=CASE WHEN _active THEN NULL ELSE now() END;
  FOR c IN SELECT company_id FROM public.sandbox_users WHERE partner='QXO' AND enrollment_method='self_service' AND enrollment_domain=d LOOP
    PERFORM public.set_platform_control(c,'account',_active,CASE WHEN _active THEN 'QXO email domain re-approved' ELSE 'QXO email domain revoked' END);
  END LOOP;
  INSERT INTO public.qxo_enrollment_events(domain,action,actor) VALUES (d,CASE WHEN _active THEN 'domain_approved' ELSE 'domain_revoked' END,auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.set_qxo_enrollment_domain(text,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_qxo_enrollment_domain(text,boolean) TO authenticated;

UPDATE public.partner_access_codes SET status='disabled',code_hash=NULL,code_hint=NULL,updated_at=now() WHERE partner='QXO';
CREATE OR REPLACE FUNCTION public.rotate_partner_code(_partner text) returns text language plpgsql security definer set search_path = public, extensions as $$
declare raw text; h text;
begin
  if not public.is_super_admin() then raise exception 'Super admin access required'; end if;
  if _partner='QXO' then raise exception 'QXO uses verified corporate email enrollment, not shared codes'; end if;
  if _partner not in ('SRS','ABC') then raise exception 'Unknown partner'; end if;
  h := upper(encode(extensions.gen_random_bytes(12), 'hex'));
  raw := _partner || '-' || substr(h,1,6) || '-' || substr(h,7,6) || '-' || substr(h,13,6) || '-' || substr(h,19,6);
  update public.partner_access_codes set code_hash = encode(extensions.digest(raw, 'sha256'), 'hex'), code_hint = right(raw, 4), status = 'active', rotated_at = now(), updated_by = auth.uid(), updated_at = now() where partner = _partner;
  insert into public.partner_access_audit(partner, actor, action) values (_partner, auth.uid(), 'rotate');
  return raw;
end $$;
REVOKE ALL ON FUNCTION public.rotate_partner_code(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.rotate_partner_code(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.redeem_partner_code(_code text) returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare n text := upper(regexp_replace(trim(coalesce(_code,'')), '\s', '', 'g')); pc public.partner_access_codes; cid uuid; fails int; used int; em text;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if n LIKE 'QXO-%' then raise exception 'QXO now uses verified corporate email enrollment at /qxo-demo'; end if;
  select count(*) into fails from public.partner_access_audit where actor = auth.uid() and action = 'redeem_failed' and at > now() - interval '15 minutes';
  if fails >= 5 then raise exception 'Too many attempts. Wait 15 minutes and try again.'; end if;
  select * into pc from public.partner_access_codes where code_hash = encode(extensions.digest(n, 'sha256'), 'hex') and status = 'active' and (expires_at is null or expires_at > now()) for update;
  if pc.partner is null then insert into public.partner_access_audit(actor, action) values (auth.uid(), 'redeem_failed'); return null; end if;
  if pc.partner='QXO' then raise exception 'QXO now uses verified corporate email enrollment at /qxo-demo'; end if;
  if exists (select 1 from public.sandbox_users where user_id = auth.uid()) then return (select company_id from public.sandbox_users where user_id = auth.uid()); end if;
  if exists (select 1 from public.company_members where user_id = auth.uid()) or public.is_super_admin() or exists (select 1 from public.platform_roles where user_id = auth.uid()) then raise exception 'Use a separate new login for the demo. This account already belongs to a real company.'; end if;
  select count(*) into used from public.sandbox_users where partner = pc.partner and via_partner_code;
  if pc.max_workspaces is not null and used >= pc.max_workspaces then raise exception 'This partner code has reached its workspace limit. Contact StormBuddy.'; end if;
  select email into em from auth.users where id = auth.uid();
  insert into public.companies (name, created_by, is_sandbox) values (pc.partner || ' Training — ' || split_part(coalesce(em,'rep'), '@', 1), auth.uid(), true) returning id into cid;
  insert into public.sandbox_users (user_id, company_id, rep_name, partner, via_partner_code, enrollment_method) values (auth.uid(), cid, split_part(coalesce(em,'rep'), '@', 1), pc.partner, true, 'partner_code');
  insert into public.company_members (company_id, user_id, role) values (cid, auth.uid(), 'owner');
  update public.partner_access_codes set redemptions = redemptions + 1, last_used_at = now() where partner = pc.partner;
  insert into public.partner_access_audit(partner, actor, action, detail) values (pc.partner, auth.uid(), 'redeem', jsonb_build_object('company', cid));
  return cid;
end $$;
REVOKE ALL ON FUNCTION public.redeem_partner_code(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_partner_code(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_sandbox_invite(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.sandbox_invites; cid uuid; em text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  IF upper(btrim(_code)) LIKE 'QXO-%' THEN RAISE EXCEPTION 'QXO now uses verified corporate email enrollment at /qxo-demo'; END IF;
  SELECT * INTO inv FROM public.sandbox_invites WHERE code = upper(trim(_code)) FOR UPDATE;
  IF inv.code IS NULL THEN RETURN public.redeem_partner_code(_code); END IF;
  IF inv.partner='QXO' THEN RAISE EXCEPTION 'QXO now uses verified corporate email enrollment at /qxo-demo'; END IF;
  IF inv.used_by IS NOT NULL OR inv.expires_at < now() THEN RAISE EXCEPTION 'That demo code is invalid, used or expired'; END IF;
  SELECT email INTO em FROM auth.users WHERE id = auth.uid();
  IF NOT inv.allow_forwarding AND (btrim(inv.rep_email) = '' OR lower(coalesce(em, '')) <> lower(btrim(inv.rep_email))) THEN RAISE EXCEPTION 'This demo invite was issued to a different email address'; END IF;
  IF EXISTS (SELECT 1 FROM public.company_members WHERE user_id = auth.uid()) OR public.is_super_admin() OR EXISTS (SELECT 1 FROM public.platform_roles WHERE user_id = auth.uid()) THEN RAISE EXCEPTION 'Use a separate new login for the demo. This account already belongs to a real company.'; END IF;
  INSERT INTO public.companies (name, created_by, is_sandbox) VALUES (inv.partner || ' Demo — ' || inv.rep_name, auth.uid(), true) RETURNING id INTO cid;
  INSERT INTO public.sandbox_users (user_id, company_id, rep_name, partner, enrollment_method) VALUES (auth.uid(), cid, inv.rep_name, inv.partner, 'invite');
  INSERT INTO public.company_members (company_id, user_id, role) VALUES (cid, auth.uid(), 'owner');
  UPDATE public.sandbox_invites SET used_by = auth.uid(), used_at = now(), company_id = cid WHERE code = inv.code;
  RETURN cid;
END $$;
REVOKE ALL ON FUNCTION public.accept_sandbox_invite(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_sandbox_invite(text) TO authenticated;