-- Existing production/platform users may accept an email-bound team invitation to one sandbox.
-- Their existing roles are unchanged; sandbox membership remains a separate company row and role.
CREATE OR REPLACE FUNCTION public.sandbox_membership_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE su uuid; sb boolean;
BEGIN
  SELECT company_id INTO su FROM public.sandbox_users WHERE user_id = NEW.user_id;
  sb := public.is_sandbox_company(NEW.company_id);
  IF sb AND su IS NULL THEN RAISE EXCEPTION 'Only registered sandbox accounts can join a sandbox company'; END IF;
  IF sb AND su <> NEW.company_id THEN RAISE EXCEPTION 'This login already belongs to a different sandbox workspace'; END IF;
  RETURN NEW;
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
  existing_sandbox uuid;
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
    -- Production memberships and platform roles are left untouched. They do not elevate the invited company role.
    SELECT company_id INTO existing_sandbox FROM public.sandbox_users WHERE user_id = auth.uid();
    IF existing_sandbox IS NOT NULL AND existing_sandbox <> inv.company_id THEN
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

REVOKE ALL ON FUNCTION public.accept_invite(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_invite(text) TO authenticated;