CREATE TABLE public.production_handoffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  job_rec_id text NOT NULL,
  lead_rec_id text,
  request_id uuid NOT NULL,
  customer text NOT NULL,
  address text NOT NULL,
  salesperson_id uuid NOT NULL,
  salesperson_name text NOT NULL,
  install_date date NOT NULL,
  start_window text NOT NULL,
  timezone text NOT NULL,
  customer_agreed boolean NOT NULL DEFAULT false,
  notes text NOT NULL DEFAULT '',
  job_context jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending_owner' CHECK (status IN ('pending_owner','approved')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text NOT NULL DEFAULT '',
  customer_reconfirmed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, request_id)
);
CREATE UNIQUE INDEX production_handoffs_one_open_job ON public.production_handoffs (company_id, job_rec_id);
GRANT SELECT ON public.production_handoffs TO authenticated;
GRANT ALL ON public.production_handoffs TO service_role;
ALTER TABLE public.production_handoffs ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.app_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  href text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX app_notifications_recipient_idx ON public.app_notifications (recipient_id, company_id, created_at DESC);
GRANT SELECT, UPDATE ON public.app_notifications TO authenticated;
GRANT ALL ON public.app_notifications TO service_role;
ALTER TABLE public.app_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own app notifications" ON public.app_notifications FOR SELECT TO authenticated USING (recipient_id = auth.uid() AND public.is_member(company_id));
CREATE POLICY "mark own app notifications read" ON public.app_notifications FOR UPDATE TO authenticated USING (recipient_id = auth.uid() AND public.is_member(company_id)) WITH CHECK (recipient_id = auth.uid());

CREATE TABLE public.warranty_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  job_rec_id text NOT NULL,
  order_id uuid REFERENCES public.material_orders(id),
  request_id uuid NOT NULL,
  manufacturer text NOT NULL,
  shingle_product text NOT NULL,
  warranty_tier text NOT NULL,
  cart_snapshot jsonb NOT NULL,
  classifications jsonb NOT NULL,
  conditions jsonb NOT NULL,
  findings jsonb NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('needs_verification','review_ready')),
  source_url text NOT NULL,
  source_version text NOT NULL,
  source_verified_at date NOT NULL,
  registration_status text NOT NULL DEFAULT 'pending' CHECK (registration_status IN ('pending','manufacturer_confirmed')),
  registration_reference text,
  registration_confirmed_at timestamptz,
  registration_confirmed_by uuid,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, request_id)
);
CREATE INDEX warranty_assessments_job_idx ON public.warranty_assessments (company_id, job_rec_id, created_at DESC);
GRANT SELECT ON public.warranty_assessments TO authenticated;
GRANT ALL ON public.warranty_assessments TO service_role;
ALTER TABLE public.warranty_assessments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_review_production(_company uuid, _job text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.account_operational(_company) AND (
    public.has_perm(_company, 'schedule', 'edit') OR
    EXISTS (SELECT 1 FROM public.crm_records j WHERE j.company_id = _company AND j.kind = 'jobs' AND j.rec_id = _job AND public.row_allowed(_company, 'jobs', 'approve', j.owner_id, j.assignees))
  )
$$;

CREATE POLICY "read allowed production handoffs" ON public.production_handoffs FOR SELECT TO authenticated
  USING (salesperson_id = auth.uid() OR public.can_review_production(company_id, job_rec_id));
CREATE POLICY "read allowed warranty assessments" ON public.warranty_assessments FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR public.can_review_production(company_id, job_rec_id));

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
    h.customer || ' · ' || h.address || ' · ' || h.salesperson_name || ' · ' || h.install_date::text || ' ' || h.start_window || ' ' || h.timezone,
    '/dashboard/production?handoff=' || h.id::text, jsonb_build_object('handoff_id', h.id, 'job', h.job_rec_id)
  FROM public.company_members m WHERE m.company_id = _company AND m.role IN ('owner','pm');
  INSERT INTO public.access_audit (company_id, lead_rec_id, actor, action, detail)
  VALUES (_company, h.lead_rec_id, auth.uid(), 'production_handoff_submitted', jsonb_build_object('handoff_id', h.id, 'job', h.job_rec_id, 'install_date', h.install_date, 'start_window', h.start_window, 'timezone', h.timezone, 'customer_agreed', true)::text);
  RETURN h;
END $$;

CREATE OR REPLACE FUNCTION public.review_production_handoff(
  _handoff uuid, _date date, _window text, _timezone text, _reconfirmed boolean, _note text
) RETURNS public.production_handoffs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE h public.production_handoffs; changed boolean; local_date date;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO h FROM public.production_handoffs WHERE id = _handoff FOR UPDATE;
  IF h.id IS NULL OR NOT public.can_review_production(h.company_id, h.job_rec_id) THEN RAISE EXCEPTION 'Handoff not found or your role cannot review it'; END IF;
  BEGIN local_date := (now() AT TIME ZONE _timezone)::date; EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Choose a valid timezone'; END;
  IF _date < local_date OR length(trim(_window)) < 1 OR length(_window) > 80 OR length(_note) > 4000 THEN RAISE EXCEPTION 'Enter a valid future schedule and review note'; END IF;
  changed := _date <> h.install_date OR trim(_window) <> h.start_window OR _timezone <> h.timezone;
  IF changed AND NOT _reconfirmed THEN RAISE EXCEPTION 'Customer reconfirmation is required for the revised date, time or timezone'; END IF;
  UPDATE public.production_handoffs SET install_date = _date, start_window = trim(_window), timezone = _timezone,
    customer_reconfirmed = _reconfirmed, review_note = trim(_note), status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  WHERE id = h.id RETURNING * INTO h;
  INSERT INTO public.app_notifications (company_id, recipient_id, kind, title, body, href, metadata)
  VALUES (h.company_id, h.salesperson_id, 'production_handoff_reviewed', 'Production handoff approved',
    h.customer || ' · ' || h.install_date::text || ' ' || h.start_window || ' ' || h.timezone || CASE WHEN changed THEN ' · customer reconfirmed revised schedule' ELSE '' END,
    '/dashboard/leads/' || h.lead_rec_id, jsonb_build_object('handoff_id', h.id, 'job', h.job_rec_id));
  INSERT INTO public.access_audit (company_id, lead_rec_id, actor, action, detail)
  VALUES (h.company_id, h.lead_rec_id, auth.uid(), 'production_handoff_approved', jsonb_build_object('handoff_id', h.id, 'job', h.job_rec_id, 'install_date', h.install_date, 'start_window', h.start_window, 'timezone', h.timezone, 'schedule_changed', changed, 'customer_reconfirmed', _reconfirmed)::text);
  RETURN h;
END $$;

CREATE OR REPLACE FUNCTION public.save_warranty_assessment(
  _company uuid, _job text, _order uuid, _request uuid, _manufacturer text, _product text, _tier text,
  _cart jsonb, _classifications jsonb, _conditions jsonb, _findings jsonb, _outcome text,
  _source_url text, _source_version text, _source_verified date
) RETURNS public.warranty_assessments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE j public.crm_records; w public.warranty_assessments;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO w FROM public.warranty_assessments WHERE company_id = _company AND request_id = _request;
  IF w.id IS NOT NULL THEN IF w.created_by <> auth.uid() THEN RAISE EXCEPTION 'This check reference belongs to another user'; END IF; RETURN w; END IF;
  SELECT * INTO j FROM public.crm_records WHERE company_id = _company AND kind = 'jobs' AND rec_id = _job;
  IF j.rec_id IS NULL OR NOT public.row_allowed(_company, 'jobs', 'view', j.owner_id, j.assignees) THEN RAISE EXCEPTION 'Job not found or your role cannot check its warranty'; END IF;
  IF _outcome NOT IN ('needs_verification','review_ready') OR _manufacturer NOT IN ('GAF','Owens Corning','TAMKO') THEN RAISE EXCEPTION 'Invalid warranty assessment'; END IF;
  IF _source_url !~ '^https://' OR length(_source_version) < 1 OR _source_verified > current_date THEN RAISE EXCEPTION 'A current manufacturer source is required'; END IF;
  IF jsonb_typeof(_cart) <> 'array' OR jsonb_typeof(_classifications) <> 'array' OR jsonb_typeof(_conditions) <> 'object' OR jsonb_typeof(_findings) <> 'array' THEN RAISE EXCEPTION 'Invalid warranty evidence'; END IF;
  INSERT INTO public.warranty_assessments (company_id, job_rec_id, order_id, request_id, manufacturer, shingle_product, warranty_tier,
    cart_snapshot, classifications, conditions, findings, outcome, source_url, source_version, source_verified_at, created_by)
  VALUES (_company, _job, _order, _request, _manufacturer, _product, _tier, _cart, _classifications, _conditions, _findings, _outcome,
    _source_url, _source_version, _source_verified, auth.uid()) RETURNING * INTO w;
  INSERT INTO public.access_audit (company_id, actor, action, detail) VALUES (_company, auth.uid(), 'warranty_check_saved', jsonb_build_object('assessment_id', w.id, 'job', _job, 'manufacturer', _manufacturer, 'tier', _tier, 'outcome', _outcome, 'source_version', _source_version)::text);
  RETURN w;
END $$;

CREATE OR REPLACE FUNCTION public.confirm_warranty_registration(_assessment uuid, _reference text)
RETURNS public.warranty_assessments LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w public.warranty_assessments;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO w FROM public.warranty_assessments WHERE id = _assessment FOR UPDATE;
  IF w.id IS NULL OR NOT public.can_review_production(w.company_id, w.job_rec_id) THEN RAISE EXCEPTION 'Assessment not found or your role cannot record manufacturer confirmation'; END IF;
  IF length(trim(_reference)) < 3 OR length(_reference) > 240 THEN RAISE EXCEPTION 'Enter the manufacturer confirmation or certificate reference'; END IF;
  UPDATE public.warranty_assessments SET registration_status = 'manufacturer_confirmed', registration_reference = trim(_reference), registration_confirmed_at = now(), registration_confirmed_by = auth.uid() WHERE id = w.id RETURNING * INTO w;
  INSERT INTO public.access_audit (company_id, actor, action, detail) VALUES (w.company_id, auth.uid(), 'warranty_manufacturer_confirmation_recorded', jsonb_build_object('assessment_id', w.id, 'reference', w.registration_reference)::text);
  RETURN w;
END $$;

REVOKE INSERT, UPDATE, DELETE ON public.production_handoffs, public.warranty_assessments FROM authenticated;
REVOKE INSERT, DELETE ON public.app_notifications FROM authenticated;
REVOKE ALL ON FUNCTION public.can_review_production(uuid,text), public.submit_production_handoff(uuid,text,text,uuid,date,text,text,text,jsonb), public.review_production_handoff(uuid,date,text,text,boolean,text), public.save_warranty_assessment(uuid,text,uuid,uuid,text,text,text,jsonb,jsonb,jsonb,jsonb,text,text,text,date), public.confirm_warranty_registration(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.submit_production_handoff(uuid,text,text,uuid,date,text,text,text,jsonb), public.review_production_handoff(uuid,date,text,text,boolean,text), public.save_warranty_assessment(uuid,text,uuid,uuid,text,text,text,jsonb,jsonb,jsonb,jsonb,text,text,text,date), public.confirm_warranty_registration(uuid,text) TO authenticated;
