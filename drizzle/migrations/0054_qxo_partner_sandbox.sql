ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS is_sandbox boolean NOT NULL DEFAULT false;

CREATE TABLE public.sandbox_users (
  user_id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  rep_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  tour_done_at timestamptz
);
CREATE TABLE public.sandbox_invites (
  code text PRIMARY KEY DEFAULT ('QXO-' || upper(substr(md5(gen_random_uuid()::text),1,8))),
  rep_name text NOT NULL,
  rep_email text NOT NULL DEFAULT '',
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  used_by uuid, used_at timestamptz, company_id uuid,
  created_by uuid, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.sandbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL, company_id uuid NOT NULL,
  event text NOT NULL, detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sandbox_events_user_day ON public.sandbox_events(user_id, event, created_at);
CREATE TABLE public.sandbox_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(), company_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('feedback','referral')),
  rating int CHECK (rating BETWEEN 1 AND 5),
  message text NOT NULL DEFAULT '' CHECK (length(message) <= 2000),
  referral_name text NOT NULL DEFAULT '' CHECK (length(referral_name) <= 120),
  referral_company text NOT NULL DEFAULT '' CHECK (length(referral_company) <= 120),
  referral_contact text NOT NULL DEFAULT '' CHECK (length(referral_contact) <= 160),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.sandbox_users TO authenticated; GRANT ALL ON public.sandbox_users TO service_role;
GRANT SELECT, INSERT, DELETE ON public.sandbox_invites TO authenticated; GRANT ALL ON public.sandbox_invites TO service_role;
GRANT SELECT, INSERT ON public.sandbox_events TO authenticated; GRANT ALL ON public.sandbox_events TO service_role;
GRANT SELECT, INSERT ON public.sandbox_feedback TO authenticated; GRANT ALL ON public.sandbox_feedback TO service_role;

ALTER TABLE public.sandbox_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sandbox_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sandbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sandbox_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own or admin reads sandbox user" ON public.sandbox_users FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_super_admin());
CREATE POLICY "admin reads invites" ON public.sandbox_invites FOR SELECT TO authenticated USING (public.is_super_admin());
CREATE POLICY "admin creates invites" ON public.sandbox_invites FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
CREATE POLICY "admin deletes unused invites" ON public.sandbox_invites FOR DELETE TO authenticated USING (public.is_super_admin() AND used_by IS NULL);
CREATE POLICY "sandbox user logs own events" ON public.sandbox_events FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.sandbox_users s WHERE s.user_id = auth.uid() AND s.company_id = sandbox_events.company_id));
CREATE POLICY "own or admin reads events" ON public.sandbox_events FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_super_admin());
CREATE POLICY "sandbox user sends feedback" ON public.sandbox_feedback FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.sandbox_users s WHERE s.user_id = auth.uid() AND s.company_id = sandbox_feedback.company_id));
CREATE POLICY "own or admin reads feedback" ON public.sandbox_feedback FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_super_admin());

CREATE OR REPLACE FUNCTION public.is_sandbox_company(_company uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT COALESCE((SELECT is_sandbox FROM public.companies WHERE id = _company), false) $$;
CREATE OR REPLACE FUNCTION public.is_sandbox_user() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (SELECT 1 FROM public.sandbox_users WHERE user_id = auth.uid()) $$;

-- Only platform admins (or the server) may flip the sandbox flag.
CREATE OR REPLACE FUNCTION public.sandbox_flag_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.is_sandbox IS DISTINCT FROM OLD.is_sandbox AND auth.uid() IS NOT NULL AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Only platform administrators can change demo mode';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER companies_sandbox_flag_guard BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.sandbox_flag_guard();

-- Demo accounts only ever belong to their own demo company; demo companies only hold demo accounts.
CREATE OR REPLACE FUNCTION public.sandbox_membership_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE su uuid; sb boolean;
BEGIN
  SELECT company_id INTO su FROM public.sandbox_users WHERE user_id = NEW.user_id;
  sb := public.is_sandbox_company(NEW.company_id);
  IF su IS NOT NULL AND su <> NEW.company_id THEN RAISE EXCEPTION 'Demo accounts cannot join other companies'; END IF;
  IF sb AND su IS NULL THEN RAISE EXCEPTION 'Only demo accounts can join a demo company'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER company_members_sandbox_guard BEFORE INSERT OR UPDATE ON public.company_members FOR EACH ROW EXECUTE FUNCTION public.sandbox_membership_guard();

-- Block connections, invitations and outbound queues for demo companies at the database.
CREATE OR REPLACE FUNCTION public.deny_sandbox_company() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF public.is_sandbox_company(NEW.company_id) THEN RAISE EXCEPTION 'Demo mode: this action is simulated and not available'; END IF;
  RETURN NEW;
END $$;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['qxo_connections','qbo_connections','qbo_oauth_states','integration_keys','harborshield_bindings','harborshield_outbox','storm_response_queue','campaign_credits','company_invites','homeowner_links','crew_access','voice_usage'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.deny_sandbox_company()', t || '_sandbox_deny', t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.accept_sandbox_invite(_code text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.sandbox_invites; cid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT * INTO inv FROM public.sandbox_invites WHERE code = upper(trim(_code)) FOR UPDATE;
  IF inv.code IS NULL OR inv.used_by IS NOT NULL OR inv.expires_at < now() THEN RAISE EXCEPTION 'That demo code is invalid, used or expired'; END IF;
  IF EXISTS (SELECT 1 FROM public.company_members WHERE user_id = auth.uid()) OR public.is_super_admin() THEN
    RAISE EXCEPTION 'Use a separate new login for the demo. This account already belongs to a real company.';
  END IF;
  INSERT INTO public.companies (name, created_by, is_sandbox) VALUES ('QXO Demo — ' || inv.rep_name, auth.uid(), true) RETURNING id INTO cid;
  INSERT INTO public.sandbox_users (user_id, company_id, rep_name) VALUES (auth.uid(), cid, inv.rep_name);
  INSERT INTO public.company_members (company_id, user_id, role) VALUES (cid, auth.uid(), 'owner');
  UPDATE public.sandbox_invites SET used_by = auth.uid(), used_at = now(), company_id = cid WHERE code = inv.code;
  RETURN cid;
END $$;

CREATE OR REPLACE FUNCTION public.reset_sandbox_company(_company uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t text;
BEGIN
  IF NOT public.is_sandbox_company(_company) THEN RAISE EXCEPTION 'Only demo companies can be reset'; END IF;
  IF NOT (public.is_super_admin() OR EXISTS (SELECT 1 FROM public.sandbox_users WHERE user_id = auth.uid() AND company_id = _company)) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  FOREACH t IN ARRAY ARRAY['commercial_proposals','commercial_sections','commercial_buildings','commercial_properties','crm_records','company_records','roof_measurements','material_orders','proposals','documents','supplements','lead_photos','field_uploads','commissions','crew_assignments','crews','marketing_content','marketing_campaigns','marketing_contacts'] LOOP
    BEGIN EXECUTE format('DELETE FROM public.%I WHERE company_id = $1', t) USING _company;
    EXCEPTION WHEN others THEN RAISE WARNING 'reset skipped %: %', t, SQLERRM; END;
  END LOOP;
  DELETE FROM public.crm_state WHERE id = _company;
  INSERT INTO public.sandbox_events (user_id, company_id, event) VALUES (COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000'), _company, 'reset');
END $$;
GRANT EXECUTE ON FUNCTION public.accept_sandbox_invite(text), public.reset_sandbox_company(uuid), public.is_sandbox_company(uuid), public.is_sandbox_user() TO authenticated;