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
  SELECT count(*) INTO n FROM public.qxo_enrollment_events e WHERE e.email=em AND e.action='request_accepted' AND e.created_at>now()-interval '1 hour';
  IF n>=s.per_email_hour THEN
    INSERT INTO public.qxo_enrollment_events(email,domain,action) VALUES (em,d,'email_rate_limited');
    RETURN QUERY SELECT false,d,'Too many verification emails were requested. Please try again later.'::text; RETURN;
  END IF;
  SELECT count(*) INTO n FROM public.qxo_enrollment_events e WHERE e.domain=d AND e.action='request_accepted' AND e.created_at>now()-interval '1 day';
  IF n>=s.per_domain_day THEN
    INSERT INTO public.qxo_enrollment_events(email,domain,action) VALUES (em,d,'domain_rate_limited');
    RETURN QUERY SELECT false,d,'The daily enrollment limit was reached. Please try again tomorrow.'::text; RETURN;
  END IF;
  IF s.max_workspaces IS NOT NULL AND (SELECT count(*) FROM public.sandbox_users su WHERE su.partner='QXO' AND su.enrollment_method='self_service')>=s.max_workspaces THEN
    INSERT INTO public.qxo_enrollment_events(email,domain,action) VALUES (em,d,'capacity_reached');
    RETURN QUERY SELECT false,d,'The QXO demo is at capacity. Please contact your StormBuddy partner manager.'::text; RETURN;
  END IF;
  INSERT INTO public.qxo_enrollment_events(email,domain,action) VALUES (em,d,'request_accepted');
  RETURN QUERY SELECT true,d,'Approved'::text;
END $$;
REVOKE ALL ON FUNCTION public.authorize_qxo_enrollment(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_qxo_enrollment(text) TO service_role;