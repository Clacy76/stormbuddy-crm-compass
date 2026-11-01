
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.companies TO authenticated;
GRANT ALL ON public.companies TO service_role;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.company_members (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','sales','pm','office')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, user_id)
);
GRANT SELECT, UPDATE, DELETE ON public.company_members TO authenticated;
GRANT ALL ON public.company_members TO service_role;
ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.company_invites (
  code text PRIMARY KEY DEFAULT upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','sales','pm','office')),
  created_by uuid NOT NULL,
  used_by uuid,
  used_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.company_invites TO authenticated;
GRANT ALL ON public.company_invites TO service_role;
ALTER TABLE public.company_invites ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_member(_company uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = _company AND user_id = auth.uid())
$$;
CREATE OR REPLACE FUNCTION public.has_company_role(_company uuid, _roles text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = _company AND user_id = auth.uid() AND role = ANY(_roles))
$$;
CREATE OR REPLACE FUNCTION public.shares_company(_other uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.company_members a JOIN public.company_members b ON a.company_id = b.company_id WHERE a.user_id = auth.uid() AND b.user_id = _other)
$$;

CREATE POLICY "own or teammate profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.shares_company(id));
CREATE POLICY "insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "members read company" ON public.companies FOR SELECT TO authenticated USING (public.is_member(id));
CREATE POLICY "owner renames company" ON public.companies FOR UPDATE TO authenticated USING (public.has_company_role(id, ARRAY['owner'])) WITH CHECK (public.has_company_role(id, ARRAY['owner']));

CREATE POLICY "members see team" ON public.company_members FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY "owner changes roles" ON public.company_members FOR UPDATE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner'])) WITH CHECK (public.has_company_role(company_id, ARRAY['owner']));
CREATE POLICY "owner removes members or self leaves" ON public.company_members FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner']) OR user_id = auth.uid());

CREATE POLICY "owner sees invites" ON public.company_invites FOR SELECT TO authenticated USING (public.has_company_role(company_id, ARRAY['owner']));
CREATE POLICY "owner creates invites" ON public.company_invites FOR INSERT TO authenticated WITH CHECK (public.has_company_role(company_id, ARRAY['owner']) AND created_by = auth.uid());
CREATE POLICY "owner deletes invites" ON public.company_invites FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner']));

-- profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email,''), '@', 1)), COALESCE(NEW.email, ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
INSERT INTO public.profiles (id, display_name, email)
SELECT id, split_part(COALESCE(email,''), '@', 1), COALESCE(email,'') FROM auth.users ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.create_company(_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF length(trim(coalesce(_name,''))) = 0 THEN RAISE EXCEPTION 'Company name required'; END IF;
  INSERT INTO public.companies (name, created_by) VALUES (trim(_name), auth.uid()) RETURNING id INTO cid;
  INSERT INTO public.company_members (company_id, user_id, role) VALUES (cid, auth.uid(), 'owner');
  RETURN cid;
END $$;

CREATE OR REPLACE FUNCTION public.accept_invite(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv public.company_invites;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO inv FROM public.company_invites WHERE code = upper(trim(_code)) FOR UPDATE;
  IF inv.code IS NULL OR inv.used_by IS NOT NULL OR inv.expires_at < now() THEN RAISE EXCEPTION 'Invite code is invalid or expired'; END IF;
  INSERT INTO public.company_members (company_id, user_id, role) VALUES (inv.company_id, auth.uid(), inv.role)
  ON CONFLICT (company_id, user_id) DO NOTHING;
  UPDATE public.company_invites SET used_by = auth.uid(), used_at = now() WHERE code = inv.code;
  RETURN inv.company_id;
END $$;

-- Owners can't demote/remove the last owner
CREATE OR REPLACE FUNCTION public.keep_one_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.role = 'owner' AND (TG_OP = 'DELETE' OR NEW.role <> 'owner') THEN
    IF NOT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = OLD.company_id AND role = 'owner' AND user_id <> OLD.user_id) THEN
      RAISE EXCEPTION 'A company needs at least one owner';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER keep_one_owner BEFORE UPDATE OR DELETE ON public.company_members FOR EACH ROW EXECUTE FUNCTION public.keep_one_owner();

-- ===== Lock down existing tables and scope them to companies
ALTER TABLE public.crm_state ADD COLUMN company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;
ALTER TABLE public.proposals ADD COLUMN company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;
ALTER TABLE public.buddy_conversation ADD COLUMN company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;
ALTER TABLE public.buddy_conversation ADD COLUMN user_id uuid;
ALTER TABLE public.buddy_messages ADD COLUMN company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE;

DROP POLICY IF EXISTS "crm state readable" ON public.crm_state;
DROP POLICY IF EXISTS "crm state updatable" ON public.crm_state;
DROP POLICY IF EXISTS "crm state writable" ON public.crm_state;
DROP POLICY IF EXISTS "proposals deletable" ON public.proposals;
DROP POLICY IF EXISTS "proposals readable" ON public.proposals;
DROP POLICY IF EXISTS "proposals updatable" ON public.proposals;
DROP POLICY IF EXISTS "proposals writable" ON public.proposals;
DROP POLICY IF EXISTS "conversation clearable" ON public.buddy_conversation;
DROP POLICY IF EXISTS "conversation readable" ON public.buddy_conversation;
DROP POLICY IF EXISTS "conversation updatable" ON public.buddy_conversation;
DROP POLICY IF EXISTS "conversation writable" ON public.buddy_conversation;
DROP POLICY IF EXISTS "buddy messages clearable" ON public.buddy_messages;
DROP POLICY IF EXISTS "buddy messages readable" ON public.buddy_messages;
DROP POLICY IF EXISTS "buddy messages writable" ON public.buddy_messages;
REVOKE ALL ON public.crm_state, public.proposals, public.buddy_conversation, public.buddy_messages FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_state, public.proposals, public.buddy_conversation, public.buddy_messages TO authenticated;

CREATE POLICY "members read crm" ON public.crm_state FOR SELECT TO authenticated USING (company_id IS NOT NULL AND public.is_member(company_id));
CREATE POLICY "members write crm" ON public.crm_state FOR INSERT TO authenticated WITH CHECK (company_id IS NOT NULL AND public.is_member(company_id) AND id = company_id::text);
CREATE POLICY "members update crm" ON public.crm_state FOR UPDATE TO authenticated USING (company_id IS NOT NULL AND public.is_member(company_id)) WITH CHECK (public.is_member(company_id) AND id = company_id::text);

CREATE POLICY "members read proposals" ON public.proposals FOR SELECT TO authenticated USING (company_id IS NOT NULL AND public.is_member(company_id));
CREATE POLICY "members add proposals" ON public.proposals FOR INSERT TO authenticated WITH CHECK (company_id IS NOT NULL AND public.is_member(company_id));
CREATE POLICY "managers edit proposals" ON public.proposals FOR UPDATE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','office','sales','pm'])) WITH CHECK (public.is_member(company_id));
CREATE POLICY "managers delete proposals" ON public.proposals FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','office']));

CREATE POLICY "own stormy chat" ON public.buddy_conversation FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_member(company_id))
  WITH CHECK (user_id = auth.uid() AND public.is_member(company_id) AND id = company_id::text || ':' || auth.uid()::text);
CREATE POLICY "members stormy log" ON public.buddy_messages FOR SELECT TO authenticated USING (company_id IS NOT NULL AND public.is_member(company_id));

-- ===== Phase 2 company records
CREATE TABLE public.company_records (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kind text NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (company_id, kind)
);
GRANT SELECT, INSERT, UPDATE ON public.company_records TO authenticated;
GRANT ALL ON public.company_records TO service_role;
ALTER TABLE public.company_records ENABLE ROW LEVEL SECURITY;

-- Which roles may read / write each kind of record.
CREATE OR REPLACE FUNCTION public.can_record(_company uuid, _kind text, _write boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN _kind IN ('job_costs','thresholds','purchasing') THEN public.has_company_role(_company, ARRAY['owner','office','pm'])
    WHEN _kind IN ('schedule','customer_jobs') THEN
      CASE WHEN _write THEN public.has_company_role(_company, ARRAY['owner','office','pm']) ELSE public.is_member(_company) END
    WHEN _kind = 'campaigns' THEN
      CASE WHEN _write THEN public.has_company_role(_company, ARRAY['owner','office','pm']) ELSE public.is_member(_company) END
    WHEN _kind IN ('books','payroll') THEN public.has_company_role(_company, ARRAY['owner','office'])
    ELSE false
  END
$$;
CREATE POLICY "read allowed records" ON public.company_records FOR SELECT TO authenticated USING (public.can_record(company_id, kind, false));
CREATE POLICY "insert allowed records" ON public.company_records FOR INSERT TO authenticated WITH CHECK (public.can_record(company_id, kind, true));
CREATE POLICY "update allowed records" ON public.company_records FOR UPDATE TO authenticated USING (public.can_record(company_id, kind, true)) WITH CHECK (public.can_record(company_id, kind, true));

-- ===== Commissions: reps see only their own
CREATE TABLE public.commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  rep_user_id uuid,
  rep_name text NOT NULL DEFAULT '',
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.commissions TO authenticated;
GRANT ALL ON public.commissions TO service_role;
ALTER TABLE public.commissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "managers or own rep read" ON public.commissions FOR SELECT TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','office']) OR (rep_user_id = auth.uid() AND public.is_member(company_id)));
CREATE POLICY "managers add" ON public.commissions FOR INSERT TO authenticated WITH CHECK (public.has_company_role(company_id, ARRAY['owner','office']));
CREATE POLICY "managers edit" ON public.commissions FOR UPDATE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','office'])) WITH CHECK (public.has_company_role(company_id, ARRAY['owner','office']));
CREATE POLICY "managers delete" ON public.commissions FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','office']));

-- Reps can only add a dispute to their own commission, nothing else.
CREATE OR REPLACE FUNCTION public.flag_commission(_id uuid, _reason text, _notes text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF length(trim(coalesce(_reason,''))) = 0 THEN RAISE EXCEPTION 'Reason required'; END IF;
  UPDATE public.commissions
     SET data = jsonb_set(data, '{dispute}', jsonb_build_object('reason', trim(_reason), 'notes', coalesce(trim(_notes),''), 'submitted', to_char(now(),'YYYY-MM-DD'), 'status', 'Open')),
         updated_at = now()
   WHERE id = _id AND rep_user_id = auth.uid() AND public.is_member(company_id) AND NOT (data ? 'dispute');
  IF NOT FOUND THEN RAISE EXCEPTION 'Commission not found'; END IF;
END $$;

-- ===== One-time claim of records created before accounts existed
CREATE OR REPLACE FUNCTION public.claim_unclaimed(_company uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c int := 0; p int := 0;
BEGIN
  IF NOT public.has_company_role(_company, ARRAY['owner']) THEN RAISE EXCEPTION 'Only an owner can claim records'; END IF;
  IF EXISTS (SELECT 1 FROM public.crm_state WHERE id = 'main' AND company_id IS NULL) THEN
    UPDATE public.crm_state SET data = (SELECT data FROM public.crm_state WHERE id = 'main'), updated_at = now() WHERE id = _company::text;
    IF NOT FOUND THEN
      INSERT INTO public.crm_state (id, company_id, data) SELECT _company::text, _company, data FROM public.crm_state WHERE id = 'main';
    END IF;
    UPDATE public.crm_state SET company_id = _company, id = 'claimed:' || _company::text WHERE id = 'main';
    c := 1;
  END IF;
  UPDATE public.proposals SET company_id = _company WHERE company_id IS NULL;
  GET DIAGNOSTICS p = ROW_COUNT;
  RETURN jsonb_build_object('crm', c, 'proposals', p);
END $$;
CREATE OR REPLACE FUNCTION public.unclaimed_count()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'crm', (SELECT count(*) FROM public.crm_state WHERE company_id IS NULL),
    'proposals', (SELECT count(*) FROM public.proposals WHERE company_id IS NULL))
$$;
REVOKE EXECUTE ON FUNCTION public.unclaimed_count() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.claim_unclaimed(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.create_company(text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.accept_invite(text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.flag_commission(uuid, text, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.unclaimed_count(), public.claim_unclaimed(uuid), public.create_company(text), public.accept_invite(text), public.flag_commission(uuid, text, text) TO authenticated;
