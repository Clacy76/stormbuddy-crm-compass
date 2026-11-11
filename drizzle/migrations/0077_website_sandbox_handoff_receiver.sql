ALTER TABLE public.sandbox_users DROP CONSTRAINT sandbox_users_enrollment_method_check;
ALTER TABLE public.sandbox_users ADD CONSTRAINT sandbox_users_enrollment_method_check CHECK (enrollment_method IN ('invite','partner_code','self_service','website_handoff'));

CREATE TABLE public.sandbox_handoff_settings (
  partner text PRIMARY KEY CHECK (partner IN ('QXO','SRS','ABC')),
  enabled boolean NOT NULL DEFAULT true,
  updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.sandbox_handoff_settings(partner) VALUES ('QXO'),('SRS'),('ABC');
ALTER TABLE public.sandbox_handoff_settings ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.sandbox_handoff_settings TO authenticated;
GRANT ALL ON public.sandbox_handoff_settings TO service_role;
CREATE POLICY "super admins read handoff settings" ON public.sandbox_handoff_settings FOR SELECT TO authenticated USING (public.is_super_admin());

CREATE TABLE public.sandbox_handoff_redemptions (
  jti text PRIMARY KEY,
  partner text NOT NULL,
  code_id text,
  user_id uuid,
  company_id uuid,
  outcome text NOT NULL,
  token_exp timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sandbox_handoff_redemptions ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.sandbox_handoff_redemptions TO authenticated;
GRANT ALL ON public.sandbox_handoff_redemptions TO service_role;
CREATE POLICY "super admins read handoff redemptions" ON public.sandbox_handoff_redemptions FOR SELECT TO authenticated USING (public.is_super_admin());

-- Called only by the server after verifying the website's HMAC token. The jti primary key makes each token single-use.
CREATE OR REPLACE FUNCTION public.redeem_sandbox_handoff(_user uuid, _jti text, _partner text, _code_id text, _email text, _exp timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE em text; confirmed timestamptz; cid uuid; existing record; p text := upper(_partner);
BEGIN
  IF p NOT IN ('QXO','SRS','ABC') THEN RAISE EXCEPTION 'Unknown partner'; END IF;
  BEGIN
    INSERT INTO public.sandbox_handoff_redemptions(jti,partner,code_id,user_id,outcome,token_exp) VALUES (_jti,p,_code_id,_user,'pending',_exp);
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'This sandbox link was already used. Request a new one from stormbuddy.co.';
  END;
  IF NOT EXISTS (SELECT 1 FROM public.sandbox_handoff_settings WHERE partner=p AND enabled) THEN
    UPDATE public.sandbox_handoff_redemptions SET outcome='disabled' WHERE jti=_jti;
    RETURN NULL;
  END IF;
  SELECT email,email_confirmed_at INTO em,confirmed FROM auth.users WHERE id=_user;
  IF em IS NULL OR confirmed IS NULL THEN RAISE EXCEPTION 'Verify your email before opening the demo'; END IF;
  IF _email IS NOT NULL AND lower(btrim(_email)) <> lower(em) THEN
    UPDATE public.sandbox_handoff_redemptions SET outcome='email_mismatch' WHERE jti=_jti;
    RETURN NULL;
  END IF;
  SELECT * INTO existing FROM public.sandbox_users WHERE user_id=_user;
  IF existing.user_id IS NOT NULL THEN
    UPDATE public.sandbox_handoff_redemptions SET outcome='existing_workspace',company_id=existing.company_id WHERE jti=_jti;
    RETURN existing.company_id;
  END IF;
  IF EXISTS (SELECT 1 FROM public.company_members WHERE user_id=_user)
     OR EXISTS (SELECT 1 FROM public.platform_roles WHERE user_id=_user) THEN
    UPDATE public.sandbox_handoff_redemptions SET outcome='real_account_blocked' WHERE jti=_jti;
    RETURN NULL;
  END IF;
  INSERT INTO public.companies(name,created_by,is_sandbox) VALUES (p||' Demo — '||split_part(em,'@',1),_user,true) RETURNING id INTO cid;
  INSERT INTO public.sandbox_users(user_id,company_id,rep_name,partner,via_partner_code,enrollment_method,enrollment_domain)
    VALUES (_user,cid,split_part(em,'@',1),p,false,'website_handoff',split_part(lower(em),'@',2));
  INSERT INTO public.company_members(company_id,user_id,role) VALUES (cid,_user,'sales');
  PERFORM public.qxo_demo_sales_permissions(cid);
  UPDATE public.sandbox_handoff_redemptions SET outcome='workspace_created',company_id=cid WHERE jti=_jti;
  RETURN cid;
END $$;
REVOKE ALL ON FUNCTION public.redeem_sandbox_handoff(uuid,text,text,text,text,timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_sandbox_handoff(uuid,text,text,text,text,timestamptz) TO service_role;