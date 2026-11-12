CREATE TABLE public.crm_access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text NOT NULL DEFAULT '',
  company_name text NOT NULL,
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','withdrawn')),
  decided_by uuid, decided_at timestamptz, decision_note text NOT NULL DEFAULT '',
  company_id uuid REFERENCES public.companies(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX crm_access_requests_one_pending ON public.crm_access_requests(user_id) WHERE status='pending';
GRANT SELECT ON public.crm_access_requests TO authenticated;
GRANT ALL ON public.crm_access_requests TO service_role;
ALTER TABLE public.crm_access_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own or super admin reads access requests" ON public.crm_access_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

CREATE OR REPLACE FUNCTION public.create_company(_name text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE cid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'CRM access requires approval. Request access and a Storm Buddy admin will review it.'; END IF;
  IF length(trim(coalesce(_name,''))) = 0 THEN RAISE EXCEPTION 'Company name required'; END IF;
  INSERT INTO public.companies (name, created_by) VALUES (trim(_name), auth.uid()) RETURNING id INTO cid;
  INSERT INTO public.company_members (company_id, user_id, role) VALUES (cid, auth.uid(), 'owner');
  INSERT INTO public.platform_admin_audit(actor, action, details) VALUES (auth.uid(), 'company_created_direct', jsonb_build_object('company_id', cid));
  RETURN cid;
END $$;

CREATE OR REPLACE FUNCTION public.request_crm_access(_company_name text, _note text DEFAULT '') RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE rid uuid; em text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF length(trim(coalesce(_company_name,''))) = 0 OR length(_company_name) > 120 THEN RAISE EXCEPTION 'Company name required'; END IF;
  SELECT email INTO em FROM auth.users WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;
  IF em IS NULL THEN RAISE EXCEPTION 'Confirm your email before requesting access'; END IF;
  SELECT id INTO rid FROM public.crm_access_requests WHERE user_id = auth.uid() AND status='pending';
  IF rid IS NOT NULL THEN RETURN rid; END IF;
  IF (SELECT count(*) FROM public.crm_access_requests WHERE user_id=auth.uid() AND created_at > now()-interval '1 day') >= 3 THEN RAISE EXCEPTION 'Too many requests today'; END IF;
  INSERT INTO public.crm_access_requests(user_id, email, company_name, note) VALUES (auth.uid(), em, trim(_company_name), left(coalesce(_note,''),500)) RETURNING id INTO rid;
  RETURN rid;
END $$;

CREATE OR REPLACE FUNCTION public.decide_crm_access(_id uuid, _approve boolean, _note text DEFAULT '') RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.crm_access_requests; cid uuid;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Super admin required'; END IF;
  SELECT * INTO r FROM public.crm_access_requests WHERE id=_id FOR UPDATE;
  IF r.id IS NULL OR r.status <> 'pending' THEN RAISE EXCEPTION 'Request is not pending'; END IF;
  IF _approve THEN
    INSERT INTO public.companies (name, created_by) VALUES (r.company_name, r.user_id) RETURNING id INTO cid;
    INSERT INTO public.company_members (company_id, user_id, role) VALUES (cid, r.user_id, 'owner');
  END IF;
  UPDATE public.crm_access_requests SET status = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
    decided_by=auth.uid(), decided_at=now(), decision_note=left(coalesce(_note,''),500), company_id=cid WHERE id=_id;
  INSERT INTO public.platform_admin_audit(actor, action, target_user, target_email, details)
    VALUES (auth.uid(), CASE WHEN _approve THEN 'crm_access_approved' ELSE 'crm_access_rejected' END, r.user_id, r.email,
      jsonb_build_object('request_id', _id, 'company_id', cid, 'company_name', r.company_name));
  RETURN cid;
END $$;

CREATE OR REPLACE FUNCTION public.claim_unclaimed(_company uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c int := 0; p int := 0;
BEGIN
  IF NOT public.is_super_admin() OR NOT public.has_company_role(_company, ARRAY['owner']) THEN RAISE EXCEPTION 'Only a platform super admin who owns the company can claim records'; END IF;
  IF EXISTS (SELECT 1 FROM public.crm_state WHERE id = 'main' AND company_id IS NULL) THEN
    UPDATE public.crm_state SET data = (SELECT data FROM public.crm_state WHERE id = 'main'), updated_at = now() WHERE id = _company::text;
    IF NOT FOUND THEN
      INSERT INTO public.crm_state (id, company_id, data) SELECT _company::text, _company, data FROM public.crm_state WHERE id = 'main';
    END IF;
    UPDATE public.crm_state SET company_id = _company, id = 'claimed:' || _company::text WHERE id = 'main';
    PERFORM public.import_crm_bundle(_company);
    c := 1;
  END IF;
  UPDATE public.proposals SET company_id = _company WHERE company_id IS NULL;
  GET DIAGNOSTICS p = ROW_COUNT;
  INSERT INTO public.platform_admin_audit(actor, action, details) VALUES (auth.uid(), 'unclaimed_records_claimed', jsonb_build_object('company_id', _company, 'crm', c, 'proposals', p));
  RETURN jsonb_build_object('crm', c, 'proposals', p);
END $$;

REVOKE ALL ON FUNCTION public.request_crm_access(text, text), public.decide_crm_access(uuid, boolean, text), public.create_company(text), public.claim_unclaimed(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_crm_access(text, text), public.decide_crm_access(uuid, boolean, text), public.create_company(text), public.claim_unclaimed(uuid) TO authenticated;