ALTER TABLE public.company_invites
  ADD COLUMN email text,
  ADD COLUMN revoked_at timestamptz,
  ADD COLUMN last_sent_at timestamptz,
  ADD COLUMN delivery_status text NOT NULL DEFAULT 'not_sent',
  ADD COLUMN delivery_note text NOT NULL DEFAULT '';

ALTER TABLE public.company_invites
  ALTER COLUMN code SET DEFAULT upper(encode(extensions.gen_random_bytes(32), 'hex'));

ALTER TABLE public.company_invites
  ADD CONSTRAINT company_invites_delivery_status_check
  CHECK (delivery_status IN ('not_sent','sent','suppressed','failed')) NOT VALID;

CREATE UNIQUE INDEX company_invites_one_open_email
  ON public.company_invites (company_id, lower(email))
  WHERE email IS NOT NULL AND used_at IS NULL AND revoked_at IS NULL;

CREATE OR REPLACE FUNCTION public.company_seat_limit(_company uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT max(e.seat_limit)
  FROM public.billing_entitlements e
  WHERE e.company_id = _company
    AND e.environment = 'live'
    AND e.product_area = 'crm'
    AND (
      (e.status IN ('active','trialing','past_due') AND (e.current_period_end IS NULL OR e.current_period_end > now()))
      OR (e.status = 'canceled' AND e.current_period_end IS NOT NULL AND e.current_period_end > now())
    )
$$;

CREATE OR REPLACE FUNCTION public.create_company_invite(_company uuid, _email text, _role text, _code text)
RETURNS public.company_invites LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv public.company_invites;
  normalized text := lower(trim(coalesce(_email, '')));
  lim integer;
  active_count integer;
  pending_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.account_operational(_company) THEN RAISE EXCEPTION 'This company account is not operational'; END IF;
  IF public.is_sandbox_company(_company) THEN RAISE EXCEPTION 'Partner sandboxes do not send live company invitations'; END IF;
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

  lim := public.company_seat_limit(_company);
  SELECT count(*) INTO active_count FROM public.company_members WHERE company_id = _company;
  SELECT count(*) INTO pending_count FROM public.company_invites
  WHERE company_id = _company AND used_at IS NULL AND revoked_at IS NULL AND expires_at > now();
  IF lim IS NOT NULL AND active_count + pending_count >= lim THEN
    RAISE EXCEPTION 'All % seats are used or reserved. Add a seat or revoke a pending invitation first.', lim;
  END IF;

  INSERT INTO public.company_invites (code, company_id, email, role, created_by, expires_at)
  VALUES (upper(trim(_code)), _company, normalized, _role, auth.uid(), now() + interval '14 days')
  RETURNING * INTO inv;
  INSERT INTO public.access_audit (company_id, actor, action, detail)
  VALUES (_company, auth.uid(), 'team_invite_created', jsonb_build_object('email', normalized, 'role', _role, 'expires_at', inv.expires_at)::text);
  RETURN inv;
END $$;

CREATE OR REPLACE FUNCTION public.resend_company_invite(_code text, _new_code text)
RETURNS public.company_invites LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv public.company_invites;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO inv FROM public.company_invites WHERE code = upper(trim(_code)) FOR UPDATE;
  IF inv.code IS NULL THEN RAISE EXCEPTION 'Invitation not found'; END IF;
  IF NOT public.account_operational(inv.company_id) THEN RAISE EXCEPTION 'This company account is not operational'; END IF;
  IF NOT public.has_perm(inv.company_id, 'admin', 'manage') THEN RAISE EXCEPTION 'Your role cannot manage invitations'; END IF;
  IF inv.role = 'owner' AND NOT public.has_company_role(inv.company_id, ARRAY['owner']) THEN RAISE EXCEPTION 'Only an owner can resend an owner invitation'; END IF;
  IF inv.used_at IS NOT NULL OR inv.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'Only a pending invitation can be resent'; END IF;
  IF inv.email IS NULL OR inv.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Create a new email-bound invitation instead'; END IF;
  IF upper(trim(coalesce(_new_code, ''))) !~ '^[A-F0-9]{64}$' THEN RAISE EXCEPTION 'A secure invitation token is required'; END IF;
  UPDATE public.company_invites
  SET code = upper(trim(_new_code)), expires_at = now() + interval '14 days',
      last_sent_at = NULL, delivery_status = 'not_sent', delivery_note = ''
  WHERE code = inv.code RETURNING * INTO inv;
  INSERT INTO public.access_audit (company_id, actor, action, detail)
  VALUES (inv.company_id, auth.uid(), 'team_invite_resent', jsonb_build_object('email', inv.email, 'role', inv.role, 'expires_at', inv.expires_at)::text);
  RETURN inv;
END $$;

CREATE OR REPLACE FUNCTION public.revoke_company_invite(_code text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv public.company_invites;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO inv FROM public.company_invites WHERE code = upper(trim(_code)) FOR UPDATE;
  IF inv.code IS NULL THEN RAISE EXCEPTION 'Invitation not found'; END IF;
  IF NOT public.has_perm(inv.company_id, 'admin', 'manage') THEN RAISE EXCEPTION 'Your role cannot manage invitations'; END IF;
  IF inv.role = 'owner' AND NOT public.has_company_role(inv.company_id, ARRAY['owner']) THEN RAISE EXCEPTION 'Only an owner can revoke an owner invitation'; END IF;
  IF inv.used_at IS NOT NULL THEN RAISE EXCEPTION 'An accepted invitation cannot be revoked'; END IF;
  UPDATE public.company_invites SET revoked_at = now() WHERE code = inv.code;
  INSERT INTO public.access_audit (company_id, actor, action, detail)
  VALUES (inv.company_id, auth.uid(), 'team_invite_revoked', jsonb_build_object('email', coalesce(inv.email, 'legacy invite'), 'role', inv.role)::text);
END $$;

CREATE OR REPLACE FUNCTION public.accept_invite(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv public.company_invites;
  me text;
  confirmed timestamptz;
  lim integer;
  active_count integer;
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

  PERFORM pg_advisory_xact_lock(hashtext(inv.company_id::text));
  IF EXISTS (SELECT 1 FROM public.company_members WHERE company_id = inv.company_id AND user_id = auth.uid()) THEN
    UPDATE public.company_invites SET used_by = auth.uid(), used_at = now() WHERE code = inv.code;
    RETURN inv.company_id;
  END IF;

  lim := public.company_seat_limit(inv.company_id);
  SELECT count(*) INTO active_count FROM public.company_members WHERE company_id = inv.company_id;
  IF lim IS NOT NULL AND active_count >= lim THEN RAISE EXCEPTION 'This company has no open seat. Ask the owner to add a seat before accepting.'; END IF;

  INSERT INTO public.company_members (company_id, user_id, role)
  VALUES (inv.company_id, auth.uid(), inv.role);
  UPDATE public.company_invites SET used_by = auth.uid(), used_at = now() WHERE code = inv.code;
  INSERT INTO public.access_audit (company_id, actor, action, detail)
  VALUES (inv.company_id, auth.uid(), 'team_invite_accepted', jsonb_build_object('email', me, 'role', inv.role)::text);
  RETURN inv.company_id;
END $$;

DROP POLICY IF EXISTS "admins create invites" ON public.company_invites;
DROP POLICY IF EXISTS "admins delete invites" ON public.company_invites;
REVOKE INSERT, UPDATE, DELETE ON public.company_invites FROM authenticated;
GRANT SELECT ON public.company_invites TO authenticated;

REVOKE ALL ON FUNCTION public.company_seat_limit(uuid) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_company_invite(uuid,text,text,text), public.resend_company_invite(text,text), public.revoke_company_invite(text), public.accept_invite(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_company_invite(uuid,text,text,text), public.resend_company_invite(text,text), public.revoke_company_invite(text), public.accept_invite(text) TO authenticated;
