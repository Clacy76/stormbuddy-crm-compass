DROP POLICY IF EXISTS "read roadmap" ON public.project_roadmaps;
CREATE POLICY "read roadmap" ON public.project_roadmaps FOR SELECT TO authenticated USING (public.room_lead_allowed(company_id, lead_rec_id, 'view') OR public.is_homeowner(company_id, lead_rec_id));
DROP POLICY IF EXISTS "write roadmap" ON public.project_roadmaps;
CREATE POLICY "write roadmap" ON public.project_roadmaps FOR INSERT TO authenticated WITH CHECK (public.room_lead_allowed(company_id, lead_rec_id, 'edit'));
DROP POLICY IF EXISTS "update roadmap" ON public.project_roadmaps;
CREATE POLICY "update roadmap" ON public.project_roadmaps FOR UPDATE TO authenticated USING (public.room_lead_allowed(company_id, lead_rec_id, 'edit')) WITH CHECK (public.room_lead_allowed(company_id, lead_rec_id, 'edit'));
DROP POLICY IF EXISTS "contractors read links" ON public.homeowner_links;
CREATE POLICY "contractors read links" ON public.homeowner_links FOR SELECT TO authenticated USING (public.room_lead_allowed(company_id, lead_rec_id, 'view') OR homeowner_id = auth.uid());
DROP POLICY IF EXISTS "contractors update links" ON public.homeowner_links;
CREATE POLICY "contractors update links" ON public.homeowner_links FOR UPDATE TO authenticated USING (public.room_lead_allowed(company_id, lead_rec_id, 'edit')) WITH CHECK (public.room_lead_allowed(company_id, lead_rec_id, 'edit'));
DROP POLICY IF EXISTS "read shared" ON public.shared_items;
CREATE POLICY "read shared" ON public.shared_items FOR SELECT TO authenticated USING (public.room_lead_allowed(company_id, lead_rec_id, 'view') OR public.is_homeowner(company_id, lead_rec_id));
DROP POLICY IF EXISTS "contractor share" ON public.shared_items;
CREATE POLICY "contractor share" ON public.shared_items FOR INSERT TO authenticated WITH CHECK (
  (public.room_lead_allowed(company_id, lead_rec_id, 'edit') AND from_homeowner = false)
  OR (public.is_homeowner(company_id, lead_rec_id) AND from_homeowner = true AND shared_by = auth.uid() AND path LIKE company_id::text || '/homeowner/' || lead_rec_id || '/%'));
DROP POLICY IF EXISTS "unshare" ON public.shared_items;
CREATE POLICY "unshare" ON public.shared_items FOR DELETE TO authenticated USING (
  (public.room_lead_allowed(company_id, lead_rec_id, 'edit') AND from_homeowner = false) OR (from_homeowner AND shared_by = auth.uid()));

CREATE OR REPLACE FUNCTION public.create_homeowner_invite(_company uuid, _lead text, _email text, _label text, _address text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE t text;
BEGIN
  IF NOT public.room_lead_allowed(_company, _lead, 'edit') THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Bad email'; END IF;
  t := encode(extensions.gen_random_bytes(24), 'hex');
  UPDATE public.homeowner_links SET revoked_at = now() WHERE company_id = _company AND lead_rec_id = _lead AND accepted_at IS NULL AND revoked_at IS NULL;
  INSERT INTO public.homeowner_links(company_id, lead_rec_id, email, label, address, token_hash, expires_at, created_by)
    VALUES (_company, _lead, lower(trim(_email)), left(_label,200), left(_address,300), encode(extensions.digest(t,'sha256'),'hex'), now() + interval '14 days', auth.uid());
  INSERT INTO public.access_audit(company_id, lead_rec_id, actor, action, detail) VALUES (_company, _lead, auth.uid(), 'homeowner_invited', lower(trim(_email)));
  RETURN t;
END $$;