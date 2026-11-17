CREATE OR REPLACE FUNCTION public.room_lead_allowed(_company uuid, _lead text, _action text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.crm_records c
    WHERE c.company_id = _company AND c.kind = 'leads' AND c.rec_id = _lead
      AND public.row_allowed(c.company_id, 'leads', _action, c.owner_id, c.assignees)
  );
$$;

CREATE OR REPLACE FUNCTION public.room_staff(_room uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.project_rooms r JOIN public.crm_records c
      ON c.company_id = r.company_id AND c.kind = 'leads' AND c.rec_id = r.lead_rec_id
    WHERE r.id = _room AND public.row_allowed(r.company_id, 'leads', 'view', c.owner_id, c.assignees)
  );
$$;

CREATE OR REPLACE FUNCTION public.room_admin(_room uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.project_rooms r JOIN public.crm_records c
      ON c.company_id = r.company_id AND c.kind = 'leads' AND c.rec_id = r.lead_rec_id
    WHERE r.id = _room AND public.row_allowed(r.company_id, 'leads', 'edit', c.owner_id, c.assignees)
  );
$$;
GRANT EXECUTE ON FUNCTION public.room_lead_allowed(uuid,text,text), public.room_staff(uuid), public.room_admin(uuid) TO authenticated;

DROP POLICY IF EXISTS "see rooms" ON public.project_rooms;
CREATE POLICY "see rooms" ON public.project_rooms FOR SELECT TO authenticated
  USING (public.room_staff(id) OR public.in_room(id));
DROP POLICY IF EXISTS "make rooms" ON public.project_rooms;
CREATE POLICY "make rooms" ON public.project_rooms FOR INSERT TO authenticated
  WITH CHECK (public.room_lead_allowed(company_id, lead_rec_id, 'edit') AND created_by = auth.uid());
DROP POLICY IF EXISTS "rename rooms" ON public.project_rooms;
CREATE POLICY "rename rooms" ON public.project_rooms FOR UPDATE TO authenticated
  USING (public.room_admin(id))
  WITH CHECK (public.room_lead_allowed(company_id, lead_rec_id, 'edit'));

CREATE OR REPLACE FUNCTION public.ensure_direct_room(_company uuid, _lead text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r uuid;
BEGIN
  IF NOT (public.room_lead_allowed(_company, _lead, 'view') OR public.is_homeowner(_company, _lead)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  SELECT id INTO r FROM public.project_rooms WHERE company_id = _company AND lead_rec_id = _lead AND kind = 'direct';
  IF r IS NULL THEN
    IF NOT public.room_lead_allowed(_company, _lead, 'edit') THEN RAISE EXCEPTION 'Not allowed'; END IF;
    INSERT INTO public.project_rooms(company_id, lead_rec_id, name, kind, created_by)
      VALUES (_company, _lead, 'Customer chat', 'direct', auth.uid()) RETURNING id INTO r;
  END IF;
  INSERT INTO public.room_members(room_id, company_id, user_id, email, display_name, role, joined_at)
    SELECT r, l.company_id, l.homeowner_id, l.email, l.label, 'homeowner', now() FROM public.homeowner_links l
    WHERE l.company_id = _company AND l.lead_rec_id = _lead AND l.homeowner_id IS NOT NULL AND l.revoked_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.room_members m WHERE m.room_id = r AND m.user_id = l.homeowner_id AND m.revoked_at IS NULL);
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.room_member_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.room_admin(NEW.room_id) THEN
    -- Exact mirror of accept_room_invite's validated pending-to-joined transition.
    IF OLD.user_id IS NULL AND OLD.joined_at IS NULL AND OLD.revoked_at IS NULL
       AND NEW.user_id = auth.uid() AND NEW.joined_at IS NOT NULL AND NEW.revoked_at IS NULL
       AND OLD.expires_at IS NOT NULL AND OLD.expires_at > now()
       AND NEW.email = OLD.email AND NEW.email = (SELECT lower(email) FROM auth.users WHERE id = auth.uid())
       AND NEW.room_id = OLD.room_id AND NEW.company_id = OLD.company_id AND NEW.role = OLD.role
       AND NEW.token_hash = OLD.token_hash AND NEW.expires_at = OLD.expires_at
       AND NEW.display_name = OLD.display_name AND NEW.invited_by = OLD.invited_by THEN
      RETURN NEW;
    END IF;
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.role IS DISTINCT FROM OLD.role OR NEW.room_id IS DISTINCT FROM OLD.room_id
       OR NEW.token_hash IS DISTINCT FROM OLD.token_hash OR NEW.joined_at IS DISTINCT FROM OLD.joined_at
       OR (NEW.revoked_at IS DISTINCT FROM OLD.revoked_at AND NEW.revoked_at IS NULL) THEN
      RAISE EXCEPTION 'Not allowed';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.room_message_parent_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE parent_company uuid;
BEGIN
  SELECT company_id INTO parent_company FROM public.project_rooms WHERE id = NEW.room_id;
  IF parent_company IS NULL OR NEW.company_id IS DISTINCT FROM parent_company THEN
    RAISE EXCEPTION 'Message company must match its room';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS room_message_parent_guard ON public.room_messages;
CREATE TRIGGER room_message_parent_guard BEFORE INSERT OR UPDATE OF room_id, company_id ON public.room_messages
  FOR EACH ROW EXECUTE FUNCTION public.room_message_parent_guard();

DROP POLICY IF EXISTS "admins manage teams" ON public.teams;
CREATE POLICY "admins manage teams" ON public.teams FOR INSERT TO authenticated
  WITH CHECK (public.has_company_role(company_id, ARRAY['owner','admin']));
DROP POLICY IF EXISTS "admins or manager edit teams" ON public.teams;
CREATE POLICY "admins or manager edit teams" ON public.teams FOR UPDATE TO authenticated
  USING (public.has_company_role(company_id, ARRAY['owner','admin']) OR manager_id = auth.uid())
  WITH CHECK (public.has_company_role(company_id, ARRAY['owner','admin']) OR manager_id = auth.uid());
DROP POLICY IF EXISTS "admins delete teams" ON public.teams;
CREATE POLICY "admins delete teams" ON public.teams FOR DELETE TO authenticated
  USING (public.has_company_role(company_id, ARRAY['owner','admin']));
DROP POLICY IF EXISTS "admins or manager add team members" ON public.team_members;
CREATE POLICY "admins or manager add team members" ON public.team_members FOR INSERT TO authenticated WITH CHECK (
  public.is_member(company_id)
  AND EXISTS (SELECT 1 FROM public.teams t WHERE t.id = team_id AND t.company_id = team_members.company_id
    AND (t.manager_id = auth.uid() OR public.has_company_role(t.company_id, ARRAY['owner','admin'])))
  AND EXISTS (SELECT 1 FROM public.company_members m WHERE m.company_id = team_members.company_id AND m.user_id = team_members.user_id));
DROP POLICY IF EXISTS "admins or manager remove team members" ON public.team_members;
CREATE POLICY "admins or manager remove team members" ON public.team_members FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.teams t WHERE t.id = team_id AND t.company_id = team_members.company_id
    AND (t.manager_id = auth.uid() OR public.has_company_role(t.company_id, ARRAY['owner','admin']))));

CREATE OR REPLACE FUNCTION public.team_parent_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.company_id IS DISTINCT FROM OLD.company_id THEN
    RAISE EXCEPTION 'A team cannot be moved to another company';
  END IF;
  IF NEW.manager_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.manager_id IS DISTINCT FROM OLD.manager_id) AND NOT EXISTS (
    SELECT 1 FROM public.company_members m
    WHERE m.company_id = NEW.company_id AND m.user_id = NEW.manager_id
      AND m.role IN ('owner','admin','sales_manager','pm')) THEN
    RAISE EXCEPTION 'Team manager must be an eligible member of the same company';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS team_parent_guard ON public.teams;
CREATE TRIGGER team_parent_guard BEFORE INSERT OR UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.team_parent_guard();

REVOKE ALL ON FUNCTION public.ensure_direct_room(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ensure_direct_room(uuid,text) TO authenticated;