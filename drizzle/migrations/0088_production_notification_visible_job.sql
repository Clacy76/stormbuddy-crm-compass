CREATE OR REPLACE FUNCTION public.submit_production_handoff(
  _company uuid, _job text, _lead text, _request uuid, _date date, _window text, _timezone text,
  _notes text, _context jsonb
) RETURNS public.production_handoffs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  j public.crm_records;
  h public.production_handoffs;
  rep text;
  local_date date;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.account_operational(_company) THEN RAISE EXCEPTION 'This company account is not operational'; END IF;
  SELECT * INTO h FROM public.production_handoffs WHERE company_id = _company AND request_id = _request;
  IF h.id IS NOT NULL THEN
    IF h.salesperson_id <> auth.uid() THEN RAISE EXCEPTION 'This submission reference belongs to another user'; END IF;
    RETURN h;
  END IF;
  SELECT * INTO j FROM public.crm_records WHERE company_id = _company AND kind = 'jobs' AND rec_id = _job;
  IF j.rec_id IS NULL OR NOT public.row_allowed(_company, 'jobs', 'view', j.owner_id, j.assignees) THEN RAISE EXCEPTION 'Job not found or your role cannot hand it off'; END IF;
  BEGIN
    local_date := (now() AT TIME ZONE _timezone)::date;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Choose a valid timezone'; END;
  IF _date < local_date THEN RAISE EXCEPTION 'Choose today or a future install date in the selected timezone'; END IF;
  IF length(trim(_window)) < 1 OR length(_window) > 80 THEN RAISE EXCEPTION 'Enter a start time or window (80 characters maximum)'; END IF;
  IF length(_notes) > 4000 OR jsonb_typeof(_context) <> 'object' THEN RAISE EXCEPTION 'Invalid handoff notes or job context'; END IF;
  SELECT coalesce(nullif(display_name, ''), email, 'Salesperson') INTO rep FROM public.profiles WHERE id = auth.uid();
  PERFORM pg_advisory_xact_lock(hashtext(_company::text || ':' || _job));
  IF EXISTS (SELECT 1 FROM public.production_handoffs WHERE company_id = _company AND job_rec_id = _job) THEN RAISE EXCEPTION 'This job already has a production handoff. Open it from Production Schedule.'; END IF;
  INSERT INTO public.production_handoffs (
    company_id, job_rec_id, lead_rec_id, request_id, customer, address, salesperson_id, salesperson_name,
    install_date, start_window, timezone, customer_agreed, notes, job_context
  ) VALUES (
    _company, _job, nullif(_lead, ''), _request, coalesce(j.data->>'customer', 'Customer'), coalesce(j.data->>'address', ''), auth.uid(), coalesce(rep, 'Salesperson'),
    _date, trim(_window), _timezone, true, trim(_notes), _context
  ) RETURNING * INTO h;
  INSERT INTO public.app_notifications (company_id, recipient_id, kind, title, body, href, metadata)
  SELECT _company, m.user_id, 'production_handoff', 'Production handoff needs review',
    h.job_rec_id || ' · ' || h.customer || ' · ' || h.address || ' · ' || h.salesperson_name || ' · ' || h.install_date::text || ' ' || h.start_window || ' ' || h.timezone,
    '/dashboard/production?handoff=' || h.id::text, jsonb_build_object('handoff_id', h.id, 'job', h.job_rec_id)
  FROM public.company_members m WHERE m.company_id = _company AND m.role IN ('owner','pm');
  INSERT INTO public.access_audit (company_id, lead_rec_id, actor, action, detail)
  VALUES (_company, h.lead_rec_id, auth.uid(), 'production_handoff_submitted', jsonb_build_object('handoff_id', h.id, 'job', h.job_rec_id, 'install_date', h.install_date, 'start_window', h.start_window, 'timezone', h.timezone, 'customer_agreed', true)::text);
  RETURN h;
END $$;