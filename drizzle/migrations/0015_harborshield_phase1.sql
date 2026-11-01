CREATE TABLE public.homeowner_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_rec_id text NOT NULL,
  email text NOT NULL,
  label text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  homeowner_id uuid,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX homeowner_links_home ON public.homeowner_links(homeowner_id);
CREATE INDEX homeowner_links_lead ON public.homeowner_links(company_id, lead_rec_id);

CREATE TABLE public.project_roadmaps (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_rec_id text NOT NULL,
  stages jsonb NOT NULL DEFAULT '[]',
  updates jsonb NOT NULL DEFAULT '[]',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (company_id, lead_rec_id)
);

CREATE TABLE public.shared_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_rec_id text NOT NULL,
  kind text NOT NULL DEFAULT 'photo',
  ref_id uuid,
  path text NOT NULL,
  name text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'General',
  from_homeowner boolean NOT NULL DEFAULT false,
  shared_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, lead_rec_id, path)
);

CREATE TABLE public.access_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id uuid NOT NULL,
  lead_rec_id text,
  actor uuid,
  action text NOT NULL,
  detail text NOT NULL DEFAULT '',
  at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.homeowner_links, public.project_roadmaps, public.shared_items TO authenticated;
GRANT SELECT, INSERT ON public.access_audit TO authenticated;
GRANT ALL ON public.homeowner_links, public.project_roadmaps, public.shared_items, public.access_audit TO service_role;

ALTER TABLE public.homeowner_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_roadmaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_audit ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_homeowner(_company uuid, _lead text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.homeowner_links WHERE company_id = _company AND lead_rec_id = _lead
    AND homeowner_id = auth.uid() AND revoked_at IS NULL AND accepted_at IS NOT NULL)
$$;

-- links: contractors with lead edit manage; homeowner reads own
CREATE POLICY "contractors read links" ON public.homeowner_links FOR SELECT TO authenticated USING (public.has_perm(company_id,'leads','view') OR homeowner_id = auth.uid());
CREATE POLICY "contractors update links" ON public.homeowner_links FOR UPDATE TO authenticated USING (public.has_perm(company_id,'leads','edit')) WITH CHECK (public.has_perm(company_id,'leads','edit'));

CREATE POLICY "read roadmap" ON public.project_roadmaps FOR SELECT TO authenticated USING (public.has_perm(company_id,'leads','view') OR public.is_homeowner(company_id, lead_rec_id));
CREATE POLICY "write roadmap" ON public.project_roadmaps FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'leads','edit'));
CREATE POLICY "update roadmap" ON public.project_roadmaps FOR UPDATE TO authenticated USING (public.has_perm(company_id,'leads','edit')) WITH CHECK (public.has_perm(company_id,'leads','edit'));

CREATE POLICY "read shared" ON public.shared_items FOR SELECT TO authenticated USING (public.has_perm(company_id,'leads','view') OR public.is_homeowner(company_id, lead_rec_id));
CREATE POLICY "contractor share" ON public.shared_items FOR INSERT TO authenticated WITH CHECK (
  (public.has_perm(company_id,'leads','edit') AND from_homeowner = false)
  OR (public.is_homeowner(company_id, lead_rec_id) AND from_homeowner = true AND shared_by = auth.uid() AND path LIKE company_id::text || '/homeowner/' || lead_rec_id || '/%'));
CREATE POLICY "unshare" ON public.shared_items FOR DELETE TO authenticated USING (
  (public.has_perm(company_id,'leads','edit') AND from_homeowner = false) OR (from_homeowner AND shared_by = auth.uid()));

CREATE POLICY "read audit" ON public.access_audit FOR SELECT TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','office_manager']));
CREATE POLICY "write audit" ON public.access_audit FOR INSERT TO authenticated WITH CHECK (actor = auth.uid() AND (public.is_member(company_id) OR public.is_homeowner(company_id, lead_rec_id)));

-- invites
CREATE OR REPLACE FUNCTION public.create_homeowner_invite(_company uuid, _lead text, _email text, _label text, _address text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE t text;
BEGIN
  IF NOT public.has_perm(_company,'leads','edit') THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Bad email'; END IF;
  t := encode(extensions.gen_random_bytes(24), 'hex');
  UPDATE public.homeowner_links SET revoked_at = now() WHERE company_id = _company AND lead_rec_id = _lead AND accepted_at IS NULL AND revoked_at IS NULL;
  INSERT INTO public.homeowner_links(company_id, lead_rec_id, email, label, address, token_hash, expires_at, created_by)
    VALUES (_company, _lead, lower(trim(_email)), left(_label,200), left(_address,300), encode(extensions.digest(t,'sha256'),'hex'), now() + interval '14 days', auth.uid());
  INSERT INTO public.access_audit(company_id, lead_rec_id, actor, action, detail) VALUES (_company, _lead, auth.uid(), 'homeowner_invited', lower(trim(_email)));
  RETURN t;
END $$;

CREATE OR REPLACE FUNCTION public.accept_homeowner_invite(_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE l public.homeowner_links; me text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in'; END IF;
  SELECT lower(email) INTO me FROM auth.users WHERE id = auth.uid();
  SELECT * INTO l FROM public.homeowner_links WHERE token_hash = encode(extensions.digest(_token,'sha256'),'hex');
  IF l.id IS NULL OR l.revoked_at IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','This invite is no longer valid.'); END IF;
  IF l.accepted_at IS NOT NULL THEN
    IF l.homeowner_id = auth.uid() THEN RETURN jsonb_build_object('ok',true); END IF;
    RETURN jsonb_build_object('ok',false,'reason','This invite was already used.');
  END IF;
  IF l.expires_at < now() THEN RETURN jsonb_build_object('ok',false,'reason','This invite has expired. Ask your contractor for a new one.'); END IF;
  IF me IS DISTINCT FROM l.email THEN RETURN jsonb_build_object('ok',false,'reason','Sign in with the email the invite was sent to: ' || l.email); END IF;
  UPDATE public.homeowner_links SET homeowner_id = auth.uid(), accepted_at = now() WHERE id = l.id;
  INSERT INTO public.access_audit(company_id, lead_rec_id, actor, action, detail) VALUES (l.company_id, l.lead_rec_id, auth.uid(), 'homeowner_joined', me);
  RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.create_homeowner_invite(uuid,text,text,text,text) FROM public, anon;
REVOKE ALL ON FUNCTION public.accept_homeowner_invite(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_homeowner_invite(uuid,text,text,text,text), public.accept_homeowner_invite(text), public.is_homeowner(uuid,text) TO authenticated;

-- storage: homeowner reads shared files + own uploads; uploads into company/homeowner/lead/
CREATE POLICY "homeowner reads shared field photos" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'field-photos' AND EXISTS (SELECT 1 FROM public.shared_items s WHERE s.path = name AND public.is_homeowner(s.company_id, s.lead_rec_id)));
CREATE POLICY "homeowner uploads" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'field-photos' AND (storage.foldername(name))[2] = 'homeowner'
  AND public.is_homeowner(((storage.foldername(name))[1])::uuid, (storage.foldername(name))[3]));