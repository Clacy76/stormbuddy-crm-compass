-- Team invitations are the one company_invites workflow permitted inside a sandbox.
-- Authenticated direct writes remain revoked; the audited security-definer RPCs below are the only app path.
CREATE OR REPLACE FUNCTION public.deny_sandbox_company() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF TG_TABLE_NAME <> 'company_invites' AND public.is_sandbox_company(NEW.company_id) THEN
    RAISE EXCEPTION 'Demo mode: this action is simulated and not available';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.create_company_invite(_company uuid, _email text, _role text, _code text)
RETURNS public.company_invites LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv public.company_invites;
  normalized text := lower(trim(coalesce(_email, '')));
  lim integer;
  active_count integer;
  pending_count integer;
  sandbox boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.account_operational(_company) THEN RAISE EXCEPTION 'This company account is not operational'; END IF;
  sandbox := public.is_sandbox_company(_company);
  IF NOT public.has_perm(_company, 'admin', 'manage') THEN RAISE EXCEPTION 'Your role cannot manage invitations'; END IF;
  IF _role NOT IN ('owner','sales_manager','sales','pm','office','crew','admin') THEN RAISE EXCEPTION 'Unknown company role'; END IF;
  IF _role = 'owner' AND NOT public.has_company_role(_company, ARRAY['owner']) THEN RAISE EXCEPTION 'Only an owner can invite another owner'; END IF;
  IF length(normalized) > 320 OR normalized !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Enter a valid email address'; END IF;
  IF upper(trim(coalesce(_code, ''))) !~ '^[A-F0-9]{64}$' THEN RAISE EXCEPTION 'A secure invitation token is required'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.company_members m JOIN auth.users u ON u.id = m.user_id
    WHERE m.company_id = _company AND lower(u.email) = normalized
  ) THEN RAISE EXCEPTION 'That person is already a company member'; END IF;

  PERFORM pg_advisory_xact_lock(hashtext(_company::text));
  IF EXISTS (
    SELECT 1 FROM public.company_invites
    WHERE company_id = _company AND lower(email) = normalized
      AND used_at IS NULL AND revoked_at IS NULL AND expires_at > now()
  ) THEN RAISE EXCEPTION 'A pending invitation already exists; use Resend instead'; END IF;

  UPDATE public.company_invites SET revoked_at = now()
  WHERE company_id = _company AND lower(email) = normalized
    AND used_at IS NULL AND revoked_at IS NULL AND expires_at <= now();

  -- Sandbox teammates never reserve or consume live paid CRM seats.
  IF NOT sandbox THEN
    lim := public.company_seat_limit(_company);
    SELECT count(*) INTO active_count FROM public.company_members WHERE company_id = _company;
    SELECT count(*) INTO pending_count FROM public.company_invites
    WHERE company_id = _company AND used_at IS NULL AND revoked_at IS NULL AND expires_at > now();
    IF lim IS NOT NULL AND active_count + pending_count >= lim THEN
      RAISE EXCEPTION 'All % seats are used or reserved. Add a seat or revoke a pending invitation first.', lim;
    END IF;
  END IF;

  INSERT INTO public.company_invites (code, company_id, email, role, created_by, expires_at)
  VALUES (upper(trim(_code)), _company, normalized, _role, auth.uid(), now() + interval '14 days')
  RETURNING * INTO inv;
  INSERT INTO public.access_audit (company_id, actor, action, detail)
  VALUES (_company, auth.uid(), 'team_invite_created', jsonb_build_object('email', normalized, 'role', _role, 'expires_at', inv.expires_at, 'sandbox', sandbox)::text);
  RETURN inv;
END $$;

CREATE OR REPLACE FUNCTION public.accept_invite(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv public.company_invites;
  me text;
  confirmed timestamptz;
  lim integer;
  active_count integer;
  target_sandbox boolean;
  existing_company uuid;
  sandbox_partner text;
  display_name text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT lower(email), email_confirmed_at INTO me, confirmed FROM auth.users WHERE id = auth.uid();
  IF confirmed IS NULL OR me IS NULL THEN RAISE EXCEPTION 'Confirm your account email before accepting this invitation'; END IF;
  SELECT * INTO inv FROM public.company_invites WHERE code = upper(trim(_code)) FOR UPDATE;
  IF inv.code IS NULL OR inv.used_at IS NOT NULL OR inv.revoked_at IS NOT NULL OR inv.expires_at <= now() THEN
    RAISE EXCEPTION 'This invitation is invalid, revoked, expired or already used';
  END IF;
  IF inv.email IS NULL THEN RAISE EXCEPTION 'This older invitation is not email-bound. Ask the company for a replacement.'; END IF;
  IF lower(inv.email) <> me THEN RAISE EXCEPTION 'Sign in with the email address that received this invitation'; END IF;
  IF NOT public.account_operational(inv.company_id) THEN RAISE EXCEPTION 'This company account is not operational'; END IF;
  SELECT is_sandbox INTO target_sandbox FROM public.companies WHERE id = inv.company_id;

  PERFORM pg_advisory_xact_lock(hashtext(inv.company_id::text));
  IF EXISTS (SELECT 1 FROM public.company_members WHERE company_id = inv.company_id AND user_id = auth.uid()) THEN
    UPDATE public.company_invites SET used_by = auth.uid(), used_at = now() WHERE code = inv.code;
    RETURN inv.company_id;
  END IF;

  IF target_sandbox THEN
    -- A sandbox teammate joins the inviter's existing workspace, never a newly created company.
    IF public.is_super_admin() OR EXISTS (SELECT 1 FROM public.platform_roles WHERE user_id = auth.uid()) THEN
      RAISE EXCEPTION 'Use a separate login without platform or production company access for this sandbox';
    END IF;
    SELECT company_id INTO existing_company FROM public.company_members WHERE user_id = auth.uid() LIMIT 1;
    IF existing_company IS NOT NULL THEN
      RAISE EXCEPTION 'This account already belongs to another company. Use a separate login for this sandbox.';
    END IF;
    SELECT company_id INTO existing_company FROM public.sandbox_users WHERE user_id = auth.uid();
    IF existing_company IS NOT NULL AND existing_company <> inv.company_id THEN
      RAISE EXCEPTION 'This login already belongs to a different sandbox workspace';
    END IF;
    SELECT partner INTO sandbox_partner FROM public.sandbox_users
    WHERE company_id = inv.company_id ORDER BY created_at LIMIT 1;
    IF sandbox_partner IS NULL THEN RAISE EXCEPTION 'This sandbox workspace has no existing owner'; END IF;
    SELECT nullif(btrim(profiles.display_name), '') INTO display_name FROM public.profiles WHERE id = auth.uid();
    INSERT INTO public.sandbox_users(user_id, company_id, rep_name, partner, via_partner_code, enrollment_method, enrollment_domain)
    VALUES (auth.uid(), inv.company_id, coalesce(display_name, split_part(me, '@', 1)), sandbox_partner, false, 'invite', split_part(me, '@', 2))
    ON CONFLICT (user_id) DO NOTHING;
    INSERT INTO public.company_members (company_id, user_id, role)
    VALUES (inv.company_id, auth.uid(), inv.role);
  ELSE
    lim := public.company_seat_limit(inv.company_id);
    SELECT count(*) INTO active_count FROM public.company_members WHERE company_id = inv.company_id;
    IF lim IS NOT NULL AND active_count >= lim THEN RAISE EXCEPTION 'This company has no open seat. Ask the owner to add a seat before accepting.'; END IF;
    INSERT INTO public.company_members (company_id, user_id, role)
    VALUES (inv.company_id, auth.uid(), inv.role);
  END IF;

  UPDATE public.company_invites SET used_by = auth.uid(), used_at = now() WHERE code = inv.code;
  INSERT INTO public.access_audit (company_id, actor, action, detail)
  VALUES (inv.company_id, auth.uid(), 'team_invite_accepted', jsonb_build_object('email', me, 'role', inv.role, 'sandbox', target_sandbox)::text);
  RETURN inv.company_id;
END $$;

REVOKE ALL ON FUNCTION public.create_company_invite(uuid,text,text,text), public.accept_invite(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_company_invite(uuid,text,text,text), public.accept_invite(text) TO authenticated;