-- Company membership administration is a fixed owner/company-admin capability.
-- Saved role_permissions overrides continue to govern records, never invitations or role grants.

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
  IF NOT public.has_company_role(_company, ARRAY['owner','admin']) THEN RAISE EXCEPTION 'Only a company owner or administrator can manage invitations'; END IF;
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

CREATE OR REPLACE FUNCTION public.resend_company_invite(_code text, _new_code text)
RETURNS public.company_invites LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv public.company_invites;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO inv FROM public.company_invites WHERE code = upper(trim(_code)) FOR UPDATE;
  IF inv.code IS NULL THEN RAISE EXCEPTION 'Invitation not found'; END IF;
  IF NOT public.account_operational(inv.company_id) THEN RAISE EXCEPTION 'This company account is not operational'; END IF;
  IF NOT public.has_company_role(inv.company_id, ARRAY['owner','admin']) THEN RAISE EXCEPTION 'Only a company owner or administrator can manage invitations'; END IF;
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
  IF NOT public.has_company_role(inv.company_id, ARRAY['owner','admin']) THEN RAISE EXCEPTION 'Only a company owner or administrator can manage invitations'; END IF;
  IF inv.role = 'owner' AND NOT public.has_company_role(inv.company_id, ARRAY['owner']) THEN RAISE EXCEPTION 'Only an owner can revoke an owner invitation'; END IF;
  IF inv.used_at IS NOT NULL THEN RAISE EXCEPTION 'An accepted invitation cannot be revoked'; END IF;
  UPDATE public.company_invites SET revoked_at = now() WHERE code = inv.code;
  INSERT INTO public.access_audit (company_id, actor, action, detail)
  VALUES (inv.company_id, auth.uid(), 'team_invite_revoked', jsonb_build_object('email', coalesce(inv.email, 'legacy invite'), 'role', inv.role)::text);
END $$;

DROP POLICY IF EXISTS "admins see invites" ON public.company_invites;
CREATE POLICY "admins see invites" ON public.company_invites FOR SELECT TO authenticated
  USING (public.has_company_role(company_id, ARRAY['owner','admin']));

DROP POLICY IF EXISTS "admins change roles" ON public.company_members;
CREATE POLICY "admins change roles" ON public.company_members FOR UPDATE TO authenticated
  USING (public.has_company_role(company_id, ARRAY['owner','admin']) AND (role <> 'owner' OR public.has_company_role(company_id, ARRAY['owner'])))
  WITH CHECK ((public.has_company_role(company_id, ARRAY['owner','admin']) AND (role <> 'owner' OR public.has_company_role(company_id, ARRAY['owner'])) AND user_id <> auth.uid()) OR public.has_company_role(company_id, ARRAY['owner']));

DROP POLICY IF EXISTS "admins remove members or self leaves" ON public.company_members;
CREATE POLICY "admins remove members or self leaves" ON public.company_members FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR (public.has_company_role(company_id, ARRAY['owner','admin']) AND (role <> 'owner' OR public.has_company_role(company_id, ARRAY['owner']))));

REVOKE ALL ON FUNCTION public.create_company_invite(uuid,text,text,text), public.resend_company_invite(text,text), public.revoke_company_invite(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_company_invite(uuid,text,text,text), public.resend_company_invite(text,text), public.revoke_company_invite(text) TO authenticated;
