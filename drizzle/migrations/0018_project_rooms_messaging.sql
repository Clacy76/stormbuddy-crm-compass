CREATE TABLE public.project_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  lead_rec_id text NOT NULL,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'group' CHECK (kind IN ('direct','group','internal')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX project_rooms_one_direct ON public.project_rooms(company_id, lead_rec_id) WHERE kind = 'direct';

CREATE TABLE public.room_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.project_rooms(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  user_id uuid,
  email text NOT NULL DEFAULT '',
  display_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'guest',
  token_hash text,
  expires_at timestamptz,
  joined_at timestamptz,
  revoked_at timestamptz,
  last_read_at timestamptz NOT NULL DEFAULT 'epoch',
  invited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX room_members_user ON public.room_members(user_id);
CREATE INDEX room_members_room ON public.room_members(room_id);

CREATE TABLE public.room_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.project_rooms(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  author_id uuid NOT NULL,
  author_name text NOT NULL DEFAULT '',
  author_side text NOT NULL DEFAULT 'contractor',
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 4000),
  attachment_path text,
  attachment_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX room_messages_room ON public.room_messages(room_id, created_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_rooms, public.room_members TO authenticated;
GRANT SELECT, INSERT ON public.room_messages TO authenticated;
GRANT ALL ON public.project_rooms, public.room_members, public.room_messages TO service_role;
ALTER TABLE public.project_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_messages ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.in_room(_room uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.room_members m JOIN public.project_rooms r ON r.id = m.room_id
     WHERE m.room_id = _room AND m.user_id = auth.uid() AND m.revoked_at IS NULL AND m.joined_at IS NOT NULL
       AND (r.kind <> 'direct' OR public.is_homeowner(r.company_id, r.lead_rec_id) OR m.role <> 'homeowner'))
$$;
CREATE OR REPLACE FUNCTION public.room_staff(_room uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.project_rooms r WHERE r.id = _room AND public.has_perm(r.company_id,'leads','view'))
$$;
CREATE OR REPLACE FUNCTION public.room_admin(_room uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.project_rooms r WHERE r.id = _room AND public.has_perm(r.company_id,'leads','edit'))
$$;
GRANT EXECUTE ON FUNCTION public.in_room(uuid), public.room_staff(uuid), public.room_admin(uuid) TO authenticated;

CREATE POLICY "see rooms" ON public.project_rooms FOR SELECT TO authenticated USING (public.has_perm(company_id,'leads','view') OR public.in_room(id));
CREATE POLICY "make rooms" ON public.project_rooms FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'leads','edit') AND created_by = auth.uid());
CREATE POLICY "rename rooms" ON public.project_rooms FOR UPDATE TO authenticated USING (public.has_perm(company_id,'leads','edit')) WITH CHECK (public.has_perm(company_id,'leads','edit'));

CREATE POLICY "see members" ON public.room_members FOR SELECT TO authenticated USING (public.room_staff(room_id) OR public.in_room(room_id));
CREATE POLICY "manage members" ON public.room_members FOR UPDATE TO authenticated USING (public.room_admin(room_id) OR user_id = auth.uid()) WITH CHECK (public.room_admin(room_id) OR (user_id = auth.uid()));

CREATE POLICY "read messages" ON public.room_messages FOR SELECT TO authenticated USING (public.room_staff(room_id) OR public.in_room(room_id));
CREATE POLICY "send messages" ON public.room_messages FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid() AND (
  (public.room_staff(room_id) AND author_side = 'contractor') OR (public.in_room(room_id) AND author_side <> 'contractor')));

-- members may only change their own read marker
CREATE OR REPLACE FUNCTION public.room_member_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.room_admin(NEW.room_id) THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.role IS DISTINCT FROM OLD.role OR NEW.room_id IS DISTINCT FROM OLD.room_id
       OR NEW.token_hash IS DISTINCT FROM OLD.token_hash OR NEW.joined_at IS DISTINCT FROM OLD.joined_at
       OR (NEW.revoked_at IS DISTINCT FROM OLD.revoked_at AND NEW.revoked_at IS NULL) THEN
      RAISE EXCEPTION 'Not allowed';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER room_member_guard BEFORE UPDATE ON public.room_members FOR EACH ROW EXECUTE FUNCTION public.room_member_guard();

-- direct room for a lead (contractor side)
CREATE OR REPLACE FUNCTION public.ensure_direct_room(_company uuid, _lead text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r uuid;
BEGIN
  IF NOT (public.has_perm(_company,'leads','view') OR public.is_homeowner(_company,_lead)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  SELECT id INTO r FROM public.project_rooms WHERE company_id = _company AND lead_rec_id = _lead AND kind = 'direct';
  IF r IS NULL THEN
    INSERT INTO public.project_rooms(company_id, lead_rec_id, name, kind, created_by) VALUES (_company, _lead, 'Customer chat', 'direct', auth.uid()) RETURNING id INTO r;
  END IF;
  INSERT INTO public.room_members(room_id, company_id, user_id, email, display_name, role, joined_at)
    SELECT r, l.company_id, l.homeowner_id, l.email, l.label, 'homeowner', now() FROM public.homeowner_links l
    WHERE l.company_id = _company AND l.lead_rec_id = _lead AND l.homeowner_id IS NOT NULL AND l.revoked_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.room_members m WHERE m.room_id = r AND m.user_id = l.homeowner_id AND m.revoked_at IS NULL);
  RETURN r;
END $$;

-- group-room guest invites (agents, adjusters, homeowner)
CREATE OR REPLACE FUNCTION public.invite_to_room(_room uuid, _email text, _name text, _role text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE t text; c uuid; k text;
BEGIN
  SELECT company_id, kind INTO c, k FROM public.project_rooms WHERE id = _room;
  IF c IS NULL OR NOT public.room_admin(_room) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF k <> 'group' THEN RAISE EXCEPTION 'Only group rooms take invites'; END IF;
  IF _email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Bad email'; END IF;
  IF _role NOT IN ('homeowner','insurance_agent','adjuster','public_adjuster','property_manager','guest') THEN RAISE EXCEPTION 'Bad role'; END IF;
  t := encode(extensions.gen_random_bytes(24), 'hex');
  INSERT INTO public.room_members(room_id, company_id, email, display_name, role, token_hash, expires_at, invited_by)
    VALUES (_room, c, lower(trim(_email)), left(_name,120), _role, encode(extensions.digest(t,'sha256'),'hex'), now() + interval '14 days', auth.uid());
  INSERT INTO public.access_audit(company_id, actor, action, detail) VALUES (c, auth.uid(), 'room_invite', _role || ' ' || lower(trim(_email)));
  RETURN t;
END $$;

CREATE OR REPLACE FUNCTION public.accept_room_invite(_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE m public.room_members; me text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in'; END IF;
  SELECT lower(email) INTO me FROM auth.users WHERE id = auth.uid();
  SELECT * INTO m FROM public.room_members WHERE token_hash = encode(extensions.digest(_token,'sha256'),'hex');
  IF m.id IS NULL OR m.revoked_at IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','This invite is no longer valid.'); END IF;
  IF m.joined_at IS NOT NULL THEN RETURN jsonb_build_object('ok', m.user_id = auth.uid(), 'reason','This invite was already used.'); END IF;
  IF m.expires_at < now() THEN RETURN jsonb_build_object('ok',false,'reason','This invite has expired.'); END IF;
  IF me IS DISTINCT FROM m.email THEN RETURN jsonb_build_object('ok',false,'reason','Sign in with the email the invite was sent to: ' || m.email); END IF;
  UPDATE public.room_members SET user_id = auth.uid(), joined_at = now() WHERE id = m.id;
  INSERT INTO public.access_audit(company_id, actor, action, detail) VALUES (m.company_id, auth.uid(), 'room_joined', m.role || ' ' || me);
  RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.ensure_direct_room(uuid,text), public.invite_to_room(uuid,text,text,text), public.accept_room_invite(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ensure_direct_room(uuid,text), public.invite_to_room(uuid,text,text,text), public.accept_room_invite(text) TO authenticated;

-- attachments: room-path files readable by room members
CREATE POLICY "room members read attachments" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'field-photos' AND (storage.foldername(storage.objects.name))[2] = 'rooms'
  AND public.in_room(((storage.foldername(storage.objects.name))[3])::uuid));
CREATE POLICY "room members upload attachments" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'field-photos' AND (storage.foldername(storage.objects.name))[2] = 'rooms'
  AND (public.in_room(((storage.foldername(storage.objects.name))[3])::uuid) OR public.room_staff(((storage.foldername(storage.objects.name))[3])::uuid)));

ALTER PUBLICATION supabase_realtime ADD TABLE public.room_messages;