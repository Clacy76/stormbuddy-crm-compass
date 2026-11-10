ALTER TABLE public.sandbox_invites
  ADD COLUMN allow_forwarding boolean NOT NULL DEFAULT false;

-- Preserve the behavior of existing open invites while making new personal invites email-bound.
UPDATE public.sandbox_invites
SET allow_forwarding = true
WHERE btrim(rep_email) = '';

ALTER TABLE public.sandbox_invites
  ADD CONSTRAINT sandbox_invite_forwarding_email_check
  CHECK (allow_forwarding OR btrim(rep_email) <> '') NOT VALID;
ALTER TABLE public.sandbox_invites
  VALIDATE CONSTRAINT sandbox_invite_forwarding_email_check;

CREATE OR REPLACE FUNCTION public.accept_sandbox_invite(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.sandbox_invites; cid uuid; em text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT * INTO inv FROM public.sandbox_invites WHERE code = upper(trim(_code)) FOR UPDATE;
  IF inv.code IS NULL THEN RETURN public.redeem_partner_code(_code); END IF;
  IF inv.used_by IS NOT NULL OR inv.expires_at < now() THEN
    RAISE EXCEPTION 'That demo code is invalid, used or expired';
  END IF;
  SELECT email INTO em FROM auth.users WHERE id = auth.uid();
  IF NOT inv.allow_forwarding AND (btrim(inv.rep_email) = '' OR lower(coalesce(em, '')) <> lower(btrim(inv.rep_email))) THEN
    RAISE EXCEPTION 'This demo invite was issued to a different email address';
  END IF;
  IF EXISTS (SELECT 1 FROM public.company_members WHERE user_id = auth.uid())
     OR public.is_super_admin()
     OR EXISTS (SELECT 1 FROM public.platform_roles WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Use a separate new login for the demo. This account already belongs to a real company.';
  END IF;
  INSERT INTO public.companies (name, created_by, is_sandbox)
  VALUES (inv.partner || ' Demo — ' || inv.rep_name, auth.uid(), true)
  RETURNING id INTO cid;
  INSERT INTO public.sandbox_users (user_id, company_id, rep_name, partner)
  VALUES (auth.uid(), cid, inv.rep_name, inv.partner);
  INSERT INTO public.company_members (company_id, user_id, role)
  VALUES (cid, auth.uid(), 'owner');
  UPDATE public.sandbox_invites
  SET used_by = auth.uid(), used_at = now(), company_id = cid
  WHERE code = inv.code;
  RETURN cid;
END $$;

-- Expiry-aware counterpart to the existing status RPC; existing callers remain valid.
CREATE OR REPLACE FUNCTION public.configure_partner_code(
  _partner text, _status text, _max int, _expires_at timestamptz
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c uuid;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Super admin access required'; END IF;
  IF _partner NOT IN ('QXO','SRS','ABC') THEN RAISE EXCEPTION 'Unknown partner'; END IF;
  IF _status NOT IN ('active','disabled','revoked') THEN RAISE EXCEPTION 'Bad status'; END IF;
  IF _status = 'active' AND _expires_at IS NOT NULL AND _expires_at <= now() THEN
    RAISE EXCEPTION 'Expiry must be in the future';
  END IF;
  UPDATE public.partner_access_codes
  SET status = _status,
      max_workspaces = _max,
      expires_at = _expires_at,
      code_hash = CASE WHEN _status = 'revoked' THEN NULL ELSE code_hash END,
      code_hint = CASE WHEN _status = 'revoked' THEN NULL ELSE code_hint END,
      updated_by = auth.uid(), updated_at = now()
  WHERE partner = _partner;
  IF _status = 'active' AND (SELECT code_hash FROM public.partner_access_codes WHERE partner = _partner) IS NULL THEN
    RAISE EXCEPTION 'Generate a code first';
  END IF;
  IF _status = 'revoked' THEN
    FOR c IN SELECT company_id FROM public.sandbox_users WHERE partner = _partner AND via_partner_code LOOP
      PERFORM public.set_platform_control(c, 'account', false, 'Partner code revoked');
    END LOOP;
  END IF;
  INSERT INTO public.partner_access_audit(partner, actor, action, detail)
  VALUES (_partner, auth.uid(), 'status:' || _status,
          jsonb_build_object('max_workspaces', _max, 'expires_at', _expires_at));
END $$;

REVOKE ALL ON FUNCTION public.configure_partner_code(text,text,int,timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.configure_partner_code(text,text,int,timestamptz) TO authenticated;