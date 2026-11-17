CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.account_consolidations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  primary_user_id uuid NOT NULL,
  alternate_user_id uuid NOT NULL,
  primary_email text NOT NULL,
  alternate_email text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'awaiting_alternate' CHECK (status IN ('awaiting_alternate','awaiting_primary','active','cancelled','revoked')),
  primary_verified_at timestamptz NOT NULL DEFAULT now(),
  alternate_verified_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  revoked_at timestamptz,
  revoke_reason text,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '60 minutes',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (primary_user_id <> alternate_user_id)
);
GRANT SELECT ON public.account_consolidations TO authenticated;
GRANT ALL ON public.account_consolidations TO service_role;
ALTER TABLE public.account_consolidations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "participants read consolidation requests" ON public.account_consolidations
  FOR SELECT TO authenticated
  USING (primary_user_id = auth.uid() OR alternate_user_id = auth.uid());

CREATE TABLE public.account_consolidation_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  consolidation_id uuid NOT NULL REFERENCES public.account_consolidations(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  role text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid,
  UNIQUE (consolidation_id, company_id)
);
GRANT SELECT ON public.account_consolidation_grants TO authenticated;
GRANT ALL ON public.account_consolidation_grants TO service_role;
ALTER TABLE public.account_consolidation_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "participants read consolidation grants" ON public.account_consolidation_grants
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.account_consolidations r
    WHERE r.id = consolidation_id
      AND (r.primary_user_id = auth.uid() OR r.alternate_user_id = auth.uid())
  ));

CREATE OR REPLACE FUNCTION public.account_consolidation_fresh()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN coalesce(auth.jwt() ->> 'auth_time', '') ~ '^[0-9]+$'
    THEN (auth.jwt() ->> 'auth_time')::bigint >= floor(extract(epoch FROM now() - interval '30 minutes'))::bigint
    ELSE false
  END
$$;

CREATE OR REPLACE FUNCTION public.start_account_consolidation(_alternate_email text, _token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  me auth.users;
  alt auth.users;
  normalized text := lower(trim(coalesce(_alternate_email, '')));
  request_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_consolidation_fresh() THEN
    RAISE EXCEPTION 'Sign in again within the last 30 minutes before starting access consolidation';
  END IF;
  SELECT * INTO me FROM auth.users WHERE id = auth.uid();
  IF me.email_confirmed_at IS NULL THEN RAISE EXCEPTION 'Verify your primary account email first'; END IF;
  IF length(normalized) > 320 OR normalized !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Enter a valid alternate email'; END IF;
  IF upper(trim(coalesce(_token, ''))) !~ '^[A-F0-9]{64}$' THEN RAISE EXCEPTION 'A secure one-time handoff code is required'; END IF;
  SELECT * INTO alt FROM auth.users WHERE lower(email) = normalized;
  IF alt.id IS NULL OR alt.email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'No confirmed CRM account matches that alternate email; sign in or recover that account first';
  END IF;
  IF alt.id = me.id THEN RAISE EXCEPTION 'Choose a different existing account'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.account_consolidations r
    WHERE r.primary_user_id = me.id AND r.alternate_user_id = alt.id
      AND ((r.status IN ('awaiting_alternate','awaiting_primary') AND r.expires_at > now()) OR r.status = 'active')
  ) THEN RAISE EXCEPTION 'These accounts already have an active or pending consolidation'; END IF;

  INSERT INTO public.account_consolidations
    (primary_user_id, alternate_user_id, primary_email, alternate_email, token_hash)
  VALUES
    (me.id, alt.id, lower(me.email), normalized, encode(digest(upper(trim(_token)), 'sha256'), 'hex'))
  RETURNING id INTO request_id;
  RETURN request_id;
END $$;

CREATE OR REPLACE FUNCTION public.verify_account_consolidation(_request uuid, _token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  r public.account_consolidations;
  me auth.users;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_consolidation_fresh() THEN
    RAISE EXCEPTION 'Sign in to the alternate account again within the last 30 minutes';
  END IF;
  SELECT * INTO r FROM public.account_consolidations
  WHERE id = _request AND token_hash = encode(digest(upper(trim(coalesce(_token, ''))), 'sha256'), 'hex')
  FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'That handoff code is invalid or already used'; END IF;
  IF r.expires_at <= now() THEN RAISE EXCEPTION 'That handoff code has expired; start again from the primary account'; END IF;
  IF r.status <> 'awaiting_alternate' THEN RAISE EXCEPTION 'That handoff code is invalid or already used'; END IF;
  SELECT * INTO me FROM auth.users WHERE id = auth.uid();
  IF me.id <> r.alternate_user_id OR me.email_confirmed_at IS NULL OR lower(me.email) <> r.alternate_email THEN
    RAISE EXCEPTION 'Sign in with the exact verified alternate account for this request';
  END IF;
  UPDATE public.account_consolidations
  SET status = 'awaiting_primary', alternate_verified_at = now()
  WHERE id = r.id;
  RETURN public.preview_account_consolidation(r.id);
END $$;

CREATE OR REPLACE FUNCTION public.preview_account_consolidation(_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE
  r public.account_consolidations;
  result jsonb;
BEGIN
  SELECT * INTO r FROM public.account_consolidations WHERE id = _request;
  IF r.id IS NULL OR auth.uid() NOT IN (r.primary_user_id, r.alternate_user_id) THEN
    RAISE EXCEPTION 'This consolidation request is not available to your account';
  END IF;
  IF r.alternate_verified_at IS NULL AND r.status NOT IN ('active','revoked') THEN
    RETURN jsonb_build_object('status', CASE WHEN r.expires_at <= now() THEN 'expired' ELSE r.status END, 'companies', '[]'::jsonb);
  END IF;

  IF r.status IN ('active','revoked') THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'companyId', c.id, 'company', c.name, 'role', g.role,
      'action', CASE WHEN g.revoked_at IS NULL THEN 'granted' ELSE 'revoked' END,
      'grantedAt', g.granted_at, 'revokedAt', g.revoked_at
    ) ORDER BY c.name), '[]'::jsonb)
    INTO result
    FROM public.account_consolidation_grants g
    JOIN public.companies c ON c.id = g.company_id
    WHERE g.consolidation_id = r.id;
  ELSE
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'companyId', c.id, 'company', c.name, 'role', sm.role,
      'action', CASE
        WHEN pm.user_id IS NOT NULL THEN 'already_present'
        WHEN c.is_sandbox THEN 'blocked_sandbox'
        WHEN NOT public.account_operational(c.id) THEN 'blocked_disabled'
        WHEN public.company_seat_limit(c.id) IS NOT NULL
          AND (SELECT count(*) FROM public.company_members x WHERE x.company_id = c.id) >= public.company_seat_limit(c.id)
          THEN 'blocked_seat'
        ELSE 'grant'
      END
    ) ORDER BY c.name), '[]'::jsonb)
    INTO result
    FROM public.company_members sm
    JOIN public.companies c ON c.id = sm.company_id
    LEFT JOIN public.company_members pm ON pm.company_id = sm.company_id AND pm.user_id = r.primary_user_id
    WHERE sm.user_id = r.alternate_user_id;
  END IF;

  RETURN jsonb_build_object(
    'status', CASE WHEN r.status IN ('awaiting_alternate','awaiting_primary') AND r.expires_at <= now() THEN 'expired' ELSE r.status END,
    'primaryEmail', r.primary_email,
    'alternateEmail', r.alternate_email,
    'expiresAt', r.expires_at,
    'companies', coalesce(result, '[]'::jsonb)
  );
END $$;

CREATE OR REPLACE FUNCTION public.confirm_account_consolidation(_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r public.account_consolidations;
  m record;
  granted integer := 0;
  skipped integer := 0;
  primary_confirmed timestamptz;
  alternate_confirmed timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_consolidation_fresh() THEN
    RAISE EXCEPTION 'Sign in to the primary account again within the last 30 minutes before confirming';
  END IF;
  SELECT * INTO r FROM public.account_consolidations WHERE id = _request FOR UPDATE;
  IF r.id IS NULL OR r.primary_user_id <> auth.uid() THEN RAISE EXCEPTION 'Only the primary account can confirm this consolidation'; END IF;
  IF r.expires_at <= now() THEN RAISE EXCEPTION 'This consolidation expired; start again'; END IF;
  IF r.status <> 'awaiting_primary' OR r.alternate_verified_at IS NULL THEN RAISE EXCEPTION 'The alternate account has not verified this request'; END IF;
  SELECT email_confirmed_at INTO primary_confirmed FROM auth.users WHERE id = r.primary_user_id;
  SELECT email_confirmed_at INTO alternate_confirmed FROM auth.users WHERE id = r.alternate_user_id;
  IF primary_confirmed IS NULL OR alternate_confirmed IS NULL THEN RAISE EXCEPTION 'Both account emails must remain verified'; END IF;

  FOR m IN
    SELECT c.id, c.name, c.is_sandbox, sm.role
    FROM public.company_members sm JOIN public.companies c ON c.id = sm.company_id
    WHERE sm.user_id = r.alternate_user_id
    ORDER BY c.id
  LOOP
    PERFORM pg_advisory_xact_lock(hashtext(m.id::text));
    IF EXISTS (SELECT 1 FROM public.company_members pm WHERE pm.company_id = m.id AND pm.user_id = r.primary_user_id) THEN
      skipped := skipped + 1;
      CONTINUE;
    END IF;
    IF m.is_sandbox THEN RAISE EXCEPTION 'Supplier sandboxes cannot be consolidated: %', m.name; END IF;
    IF NOT public.account_operational(m.id) THEN RAISE EXCEPTION 'Company access is disabled: %', m.name; END IF;
    IF public.company_seat_limit(m.id) IS NOT NULL
       AND (SELECT count(*) FROM public.company_members x WHERE x.company_id = m.id) >= public.company_seat_limit(m.id) THEN
      RAISE EXCEPTION 'Company % has no open seat; review the preview after adding a seat', m.name;
    END IF;
    INSERT INTO public.company_members (company_id, user_id, role) VALUES (m.id, r.primary_user_id, m.role);
    INSERT INTO public.account_consolidation_grants (consolidation_id, company_id, role) VALUES (r.id, m.id, m.role);
    INSERT INTO public.access_audit (company_id, actor, action, detail)
    VALUES (m.id, auth.uid(), 'account_access_consolidated', jsonb_build_object(
      'request', r.id, 'primary_email', r.primary_email, 'alternate_email', r.alternate_email, 'role', m.role
    )::text);
    granted := granted + 1;
  END LOOP;
  IF granted = 0 THEN RAISE EXCEPTION 'No new eligible company access is available to consolidate'; END IF;
  UPDATE public.account_consolidations SET status = 'active', completed_at = now() WHERE id = r.id;
  RETURN jsonb_build_object('granted', granted, 'alreadyPresent', skipped);
END $$;

CREATE OR REPLACE FUNCTION public.cancel_account_consolidation(_request uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.account_consolidations;
BEGIN
  SELECT * INTO r FROM public.account_consolidations WHERE id = _request FOR UPDATE;
  IF r.id IS NULL OR auth.uid() NOT IN (r.primary_user_id, r.alternate_user_id) THEN RAISE EXCEPTION 'This request is not available'; END IF;
  IF r.status NOT IN ('awaiting_alternate','awaiting_primary') THEN RAISE EXCEPTION 'Only a pending consolidation can be cancelled'; END IF;
  UPDATE public.account_consolidations SET status = 'cancelled', cancelled_at = now() WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.revoke_account_consolidation(_request uuid, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r public.account_consolidations;
  g record;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_consolidation_fresh() THEN RAISE EXCEPTION 'Sign in again within the last 30 minutes before revoking access'; END IF;
  SELECT * INTO r FROM public.account_consolidations WHERE id = _request FOR UPDATE;
  IF r.id IS NULL OR auth.uid() NOT IN (r.primary_user_id, r.alternate_user_id) THEN RAISE EXCEPTION 'This consolidation is not available'; END IF;
  IF r.status <> 'active' THEN RAISE EXCEPTION 'Only active consolidated access can be revoked'; END IF;
  FOR g IN SELECT * FROM public.account_consolidation_grants WHERE consolidation_id = r.id AND revoked_at IS NULL ORDER BY company_id LOOP
    PERFORM pg_advisory_xact_lock(hashtext(g.company_id::text));
    DELETE FROM public.company_members WHERE company_id = g.company_id AND user_id = r.primary_user_id;
    UPDATE public.account_consolidation_grants SET revoked_at = now(), revoked_by = auth.uid() WHERE id = g.id;
    INSERT INTO public.access_audit (company_id, actor, action, detail)
    VALUES (g.company_id, auth.uid(), 'account_access_consolidation_revoked', jsonb_build_object(
      'request', r.id, 'primary_email', r.primary_email, 'alternate_email', r.alternate_email, 'reason', left(trim(coalesce(_reason, '')), 300)
    )::text);
  END LOOP;
  UPDATE public.account_consolidations
  SET status = 'revoked', revoked_at = now(), revoke_reason = left(trim(coalesce(_reason, '')), 300)
  WHERE id = r.id;
END $$;

REVOKE ALL ON FUNCTION public.account_consolidation_fresh() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.start_account_consolidation(text,text), public.verify_account_consolidation(uuid,text), public.preview_account_consolidation(uuid), public.confirm_account_consolidation(uuid), public.cancel_account_consolidation(uuid), public.revoke_account_consolidation(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.start_account_consolidation(text,text), public.verify_account_consolidation(uuid,text), public.preview_account_consolidation(uuid), public.confirm_account_consolidation(uuid), public.cancel_account_consolidation(uuid), public.revoke_account_consolidation(uuid,text) TO authenticated;

COMMENT ON TABLE public.account_consolidations IS 'Verified two-account company-access bridge; never an auth-user merge or platform-role grant.';
COMMENT ON TABLE public.account_consolidation_grants IS 'Exact company memberships inserted by a confirmed consolidation, for audit and reversibility.';