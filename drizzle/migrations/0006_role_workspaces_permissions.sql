-- ===== Roles: add sales manager, crew/subcontractor, company administrator
ALTER TABLE public.company_members DROP CONSTRAINT IF EXISTS company_members_role_check;
ALTER TABLE public.company_members ADD CONSTRAINT company_members_role_check CHECK (role IN ('owner','sales_manager','sales','pm','office','crew','admin'));
ALTER TABLE public.company_invites DROP CONSTRAINT IF EXISTS company_invites_role_check;
ALTER TABLE public.company_invites ADD CONSTRAINT company_invites_role_check CHECK (role IN ('owner','sales_manager','sales','pm','office','crew','admin'));

-- ===== Teams
CREATE TABLE public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  manager_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.team_members (
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  PRIMARY KEY (team_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teams TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.team_members TO authenticated;
GRANT ALL ON public.teams TO service_role;
GRANT ALL ON public.team_members TO service_role;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

-- ===== Permission overrides (defaults live in default_scope)
CREATE TABLE public.role_permissions (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('sales_manager','sales','pm','office','crew','admin')),
  area text NOT NULL,
  action text NOT NULL CHECK (action IN ('view','create','edit','delete','approve','export','manage')),
  scope text NOT NULL CHECK (scope IN ('none','own','assigned','team','company')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, role, area, action)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.role_permissions TO authenticated;
GRANT ALL ON public.role_permissions TO service_role;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

-- Safe, least-privilege default templates.
CREATE OR REPLACE FUNCTION public.default_scope(_role text, _area text, _action text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN _role = 'owner' THEN 'company'
    WHEN _role = 'admin' THEN CASE WHEN _area IN ('admin','integrations') THEN 'company' ELSE 'none' END
    WHEN _role = 'sales_manager' THEN CASE
      WHEN _area IN ('leads','customers','appointments','messages','health_reports','proposals') THEN 'team'
      WHEN _area = 'jobs' THEN CASE WHEN _action IN ('view','export') THEN 'team' ELSE 'none' END
      WHEN _area = 'campaigns' THEN 'company'
      WHEN _area IN ('schedule','vendors') THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      WHEN _area = 'commissions' THEN CASE WHEN _action IN ('view','export') THEN 'team' ELSE 'none' END
      ELSE 'none' END
    WHEN _role = 'sales' THEN CASE
      WHEN _area IN ('leads','customers','appointments','messages','health_reports','proposals') THEN CASE WHEN _action IN ('view','create','edit','export') THEN 'own' ELSE 'none' END
      WHEN _area = 'jobs' THEN CASE WHEN _action = 'view' THEN 'own' ELSE 'none' END
      WHEN _area = 'commissions' THEN CASE WHEN _action IN ('view','export') THEN 'own' ELSE 'none' END
      WHEN _area IN ('schedule','campaigns','vendors') THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      ELSE 'none' END
    WHEN _role = 'pm' THEN CASE
      WHEN _area = 'jobs' THEN CASE WHEN _action IN ('view','create','edit','export','approve') THEN 'assigned' ELSE 'none' END
      WHEN _area IN ('customers','appointments','messages','health_reports') THEN CASE WHEN _action IN ('view','create','edit') THEN 'assigned' ELSE 'none' END
      WHEN _area IN ('schedule','purchasing','vendors') THEN CASE WHEN _action = 'delete' THEN 'none' ELSE 'company' END
      WHEN _area = 'job_costs' THEN CASE WHEN _action IN ('view','edit') THEN 'assigned' ELSE 'none' END
      WHEN _area = 'campaigns' THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      ELSE 'none' END
    WHEN _role = 'office' THEN CASE
      WHEN _area IN ('leads','customers','jobs','appointments','messages','proposals','accounting','schedule','vendors') THEN 'company'
      WHEN _area IN ('health_reports','purchasing','campaigns','job_costs') THEN CASE WHEN _action IN ('view','export') THEN 'company' ELSE 'none' END
      ELSE 'none' END
    WHEN _role = 'crew' THEN CASE
      WHEN _area = 'jobs' THEN CASE WHEN _action IN ('view','edit') THEN 'assigned' ELSE 'none' END
      WHEN _area = 'health_reports' THEN CASE WHEN _action IN ('view','create') THEN 'assigned' ELSE 'none' END
      WHEN _area = 'schedule' THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      ELSE 'none' END
    ELSE 'none' END
$$;

CREATE OR REPLACE FUNCTION public.my_role(_company uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.company_members WHERE company_id = _company AND user_id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.my_scope(_company uuid, _area text, _action text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN r.role IS NULL THEN 'none'
              WHEN r.role = 'owner' THEN 'company'
              ELSE coalesce((SELECT scope FROM public.role_permissions p WHERE p.company_id = _company AND p.role = r.role AND p.area = _area AND p.action = _action), public.default_scope(r.role, _area, _action)) END
  FROM (SELECT public.my_role(_company) AS role) r
$$;

CREATE OR REPLACE FUNCTION public.my_team_users(_company uuid)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT tm.user_id FROM public.team_members tm JOIN public.teams t ON t.id = tm.team_id
   WHERE t.company_id = _company AND (t.manager_id = auth.uid() OR EXISTS (SELECT 1 FROM public.team_members me WHERE me.team_id = t.id AND me.user_id = auth.uid()))
  UNION SELECT auth.uid()
$$;

-- Can the caller perform _action in _area on a row with this owner / assignees?
CREATE OR REPLACE FUNCTION public.row_allowed(_company uuid, _area text, _action text, _owner uuid, _assignees uuid[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE public.my_scope(_company, _area, _action)
    WHEN 'company' THEN true
    WHEN 'team' THEN _owner IN (SELECT public.my_team_users(_company)) OR EXISTS (SELECT 1 FROM unnest(coalesce(_assignees,'{}')) a WHERE a IN (SELECT public.my_team_users(_company)))
    WHEN 'assigned' THEN _owner = auth.uid() OR auth.uid() = ANY(coalesce(_assignees,'{}'))
    WHEN 'own' THEN _owner = auth.uid()
    ELSE false END
$$;

CREATE OR REPLACE FUNCTION public.has_perm(_company uuid, _area text, _action text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.my_scope(_company, _area, _action) <> 'none'
$$;

-- Teams policies
CREATE POLICY "members see teams" ON public.teams FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY "admins manage teams" ON public.teams FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'admin','manage'));
CREATE POLICY "admins or manager edit teams" ON public.teams FOR UPDATE TO authenticated USING (public.has_perm(company_id,'admin','manage') OR manager_id = auth.uid()) WITH CHECK (public.has_perm(company_id,'admin','manage') OR manager_id = auth.uid());
CREATE POLICY "admins delete teams" ON public.teams FOR DELETE TO authenticated USING (public.has_perm(company_id,'admin','manage'));
CREATE POLICY "members see team members" ON public.team_members FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY "admins or manager add team members" ON public.team_members FOR INSERT TO authenticated WITH CHECK (
  public.is_member(company_id) AND EXISTS (SELECT 1 FROM public.teams t WHERE t.id = team_id AND t.company_id = team_members.company_id AND (t.manager_id = auth.uid() OR public.has_perm(t.company_id,'admin','manage')))
  AND EXISTS (SELECT 1 FROM public.company_members m WHERE m.company_id = team_members.company_id AND m.user_id = team_members.user_id));
CREATE POLICY "admins or manager remove team members" ON public.team_members FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.teams t WHERE t.id = team_id AND (t.manager_id = auth.uid() OR public.has_perm(t.company_id,'admin','manage'))));

-- Permission overrides: everyone in the company can read (to build menus); only owners change them.
CREATE POLICY "members read permissions" ON public.role_permissions FOR SELECT TO authenticated USING (public.is_member(company_id));
CREATE POLICY "owner sets permissions" ON public.role_permissions FOR INSERT TO authenticated WITH CHECK (public.has_company_role(company_id, ARRAY['owner']));
CREATE POLICY "owner updates permissions" ON public.role_permissions FOR UPDATE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner'])) WITH CHECK (public.has_company_role(company_id, ARRAY['owner']));
CREATE POLICY "owner resets permissions" ON public.role_permissions FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner']));

-- ===== Members & invites: managed by owner or administrator; only owners hand out the owner role
DROP POLICY IF EXISTS "owner changes roles" ON public.company_members;
DROP POLICY IF EXISTS "owner removes members or self leaves" ON public.company_members;
CREATE POLICY "admins change roles" ON public.company_members FOR UPDATE TO authenticated
  USING (public.has_perm(company_id,'admin','manage') AND (role <> 'owner' OR public.has_company_role(company_id, ARRAY['owner'])))
  WITH CHECK (public.has_perm(company_id,'admin','manage') AND (role <> 'owner' OR public.has_company_role(company_id, ARRAY['owner'])) AND user_id <> auth.uid() OR public.has_company_role(company_id, ARRAY['owner']));
CREATE POLICY "admins remove members or self leaves" ON public.company_members FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR (public.has_perm(company_id,'admin','manage') AND (role <> 'owner' OR public.has_company_role(company_id, ARRAY['owner']))));
DROP POLICY IF EXISTS "owner sees invites" ON public.company_invites;
DROP POLICY IF EXISTS "owner creates invites" ON public.company_invites;
DROP POLICY IF EXISTS "owner deletes invites" ON public.company_invites;
CREATE POLICY "admins see invites" ON public.company_invites FOR SELECT TO authenticated USING (public.has_perm(company_id,'admin','manage'));
CREATE POLICY "admins create invites" ON public.company_invites FOR INSERT TO authenticated WITH CHECK (public.has_perm(company_id,'admin','manage') AND created_by = auth.uid() AND (role <> 'owner' OR public.has_company_role(company_id, ARRAY['owner'])));
CREATE POLICY "admins delete invites" ON public.company_invites FOR DELETE TO authenticated USING (public.has_perm(company_id,'admin','manage'));

-- ===== Individual CRM records with owner + assignees
CREATE TABLE public.crm_records (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('leads','customers','jobs','appointments','messages','vendors','health_reports')),
  rec_id text NOT NULL,
  data jsonb NOT NULL,
  owner_id uuid DEFAULT auth.uid(),
  assignees uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, kind, rec_id)
);
CREATE INDEX crm_records_owner_idx ON public.crm_records (company_id, owner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_records TO authenticated;
GRANT ALL ON public.crm_records TO service_role;
ALTER TABLE public.crm_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view allowed crm records" ON public.crm_records FOR SELECT TO authenticated USING (public.row_allowed(company_id, kind, 'view', owner_id, assignees));
CREATE POLICY "create allowed crm records" ON public.crm_records FOR INSERT TO authenticated WITH CHECK (public.row_allowed(company_id, kind, 'create', owner_id, assignees));
CREATE POLICY "edit allowed crm records" ON public.crm_records FOR UPDATE TO authenticated USING (public.row_allowed(company_id, kind, 'edit', owner_id, assignees)) WITH CHECK (public.row_allowed(company_id, kind, 'edit', owner_id, assignees));
CREATE POLICY "delete allowed crm records" ON public.crm_records FOR DELETE TO authenticated USING (public.row_allowed(company_id, kind, 'delete', owner_id, assignees));

-- Copy a company's saved CRM bundle into individual records (nothing is deleted; the bundle stays as a backup).
CREATE OR REPLACE FUNCTION public.import_crm_bundle(_company uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d jsonb; own uuid;
BEGIN
  SELECT data INTO d FROM public.crm_state WHERE id = _company::text;
  IF d IS NULL THEN RETURN; END IF;
  SELECT user_id INTO own FROM public.company_members WHERE company_id = _company AND role = 'owner' LIMIT 1;
  INSERT INTO public.crm_records (company_id, kind, rec_id, data, owner_id)
    SELECT _company, k.kind, e->>'id', e, own
      FROM (VALUES ('leads','leads'),('jobs','jobs'),('customers','clients'),('appointments','events'),('vendors','vendors')) AS k(kind, key),
           LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(d->k.key) = 'array' THEN d->k.key ELSE '[]'::jsonb END) e
     WHERE e ? 'id'
  ON CONFLICT DO NOTHING;
  INSERT INTO public.crm_records (company_id, kind, rec_id, data, owner_id)
    SELECT _company, 'messages', t.key, jsonb_build_object('leadId', t.key, 'list', t.value), own
      FROM jsonb_each(CASE WHEN jsonb_typeof(d->'threads') = 'object' THEN d->'threads' ELSE '{}'::jsonb END) t
  ON CONFLICT DO NOTHING;
END $$;
REVOKE EXECUTE ON FUNCTION public.import_crm_bundle(uuid) FROM anon, authenticated, public;

DO $$ DECLARE c uuid; BEGIN
  FOR c IN SELECT company_id FROM public.crm_state WHERE company_id IS NOT NULL AND id = company_id::text LOOP
    PERFORM public.import_crm_bundle(c);
  END LOOP;
END $$;

-- Claim now also imports into individual records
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
    PERFORM public.import_crm_bundle(_company);
    c := 1;
  END IF;
  UPDATE public.proposals SET company_id = _company WHERE company_id IS NULL;
  GET DIAGNOSTICS p = ROW_COUNT;
  RETURN jsonb_build_object('crm', c, 'proposals', p);
END $$;

-- ===== Proposals: owner of the proposal + permission scope
ALTER TABLE public.proposals ADD COLUMN IF NOT EXISTS created_by uuid DEFAULT auth.uid();
DROP POLICY IF EXISTS "members read proposals" ON public.proposals;
DROP POLICY IF EXISTS "members add proposals" ON public.proposals;
DROP POLICY IF EXISTS "managers edit proposals" ON public.proposals;
DROP POLICY IF EXISTS "managers delete proposals" ON public.proposals;
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='proposals' LOOP
    EXECUTE format('DROP POLICY %I ON public.proposals', r.policyname);
  END LOOP;
END $$;
CREATE POLICY "view allowed proposals" ON public.proposals FOR SELECT TO authenticated USING (company_id IS NOT NULL AND public.row_allowed(company_id, 'proposals', 'view', created_by, '{}'));
CREATE POLICY "create allowed proposals" ON public.proposals FOR INSERT TO authenticated WITH CHECK (company_id IS NOT NULL AND public.row_allowed(company_id, 'proposals', 'create', created_by, '{}'));
CREATE POLICY "edit allowed proposals" ON public.proposals FOR UPDATE TO authenticated USING (public.row_allowed(company_id, 'proposals', 'edit', created_by, '{}')) WITH CHECK (public.row_allowed(company_id, 'proposals', 'edit', created_by, '{}'));
CREATE POLICY "delete allowed proposals" ON public.proposals FOR DELETE TO authenticated USING (public.row_allowed(company_id, 'proposals', 'delete', created_by, '{}'));

-- ===== Shared company records now follow the permission model
CREATE OR REPLACE FUNCTION public.can_record(_company uuid, _kind text, _write boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_perm(_company,
    CASE WHEN _kind IN ('job_costs','thresholds') THEN 'job_costs'
         WHEN _kind = 'purchasing' THEN 'purchasing'
         WHEN _kind IN ('schedule','customer_jobs') THEN 'schedule'
         WHEN _kind = 'campaigns' THEN 'campaigns'
         WHEN _kind = 'books' THEN 'accounting'
         WHEN _kind = 'payroll' THEN 'payroll'
         ELSE 'none' END,
    CASE WHEN _write THEN 'edit' ELSE 'view' END)
$$;

-- ===== Commissions: scope-based, with audit history
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='commissions' LOOP
    EXECUTE format('DROP POLICY %I ON public.commissions', r.policyname);
  END LOOP;
END $$;
CREATE POLICY "view allowed commissions" ON public.commissions FOR SELECT TO authenticated USING (public.row_allowed(company_id, 'commissions', 'view', rep_user_id, '{}'));
CREATE POLICY "manage commissions add" ON public.commissions FOR INSERT TO authenticated WITH CHECK (public.my_scope(company_id, 'commissions', 'manage') = 'company');
CREATE POLICY "approve commissions" ON public.commissions FOR UPDATE TO authenticated USING (public.row_allowed(company_id, 'commissions', 'approve', rep_user_id, '{}') AND rep_user_id IS DISTINCT FROM auth.uid() OR public.my_scope(company_id,'commissions','approve') = 'company') WITH CHECK (public.row_allowed(company_id, 'commissions', 'approve', rep_user_id, '{}'));
CREATE POLICY "manage commissions delete" ON public.commissions FOR DELETE TO authenticated USING (public.my_scope(company_id, 'commissions', 'manage') = 'company');

CREATE TABLE public.commission_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id uuid NOT NULL,
  commission_id uuid NOT NULL,
  actor uuid,
  action text NOT NULL,
  before jsonb,
  after jsonb,
  at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.commission_audit TO authenticated;
GRANT ALL ON public.commission_audit TO service_role;
ALTER TABLE public.commission_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view audit like commissions" ON public.commission_audit FOR SELECT TO authenticated USING (
  public.my_scope(company_id,'commissions','approve') = 'company'
  OR EXISTS (SELECT 1 FROM public.commissions c WHERE c.id = commission_id AND public.row_allowed(c.company_id,'commissions','view',c.rep_user_id,'{}')));
CREATE OR REPLACE FUNCTION public.log_commission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.commission_audit (company_id, commission_id, actor, action, before, after)
  VALUES (coalesce(NEW.company_id, OLD.company_id), coalesce(NEW.id, OLD.id), auth.uid(), lower(TG_OP),
          CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END, CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END);
  RETURN coalesce(NEW, OLD);
END $$;
REVOKE EXECUTE ON FUNCTION public.log_commission() FROM anon, authenticated, public;
CREATE TRIGGER commissions_audit AFTER INSERT OR UPDATE OR DELETE ON public.commissions FOR EACH ROW EXECUTE FUNCTION public.log_commission();

-- Permissions summary for the signed-in user (drives the menu)
CREATE OR REPLACE FUNCTION public.my_permissions(_company uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_object_agg(a || ':' || x, public.my_scope(_company, a, x)), '{}'::jsonb)
  FROM unnest(ARRAY['leads','customers','jobs','appointments','messages','vendors','health_reports','proposals','accounting','payroll','commissions','job_costs','purchasing','schedule','campaigns','admin','integrations']) a,
       unnest(ARRAY['view','create','edit','delete','approve','export','manage']) x
  WHERE public.is_member(_company)
$$;

REVOKE EXECUTE ON FUNCTION public.my_role(uuid), public.my_scope(uuid,text,text), public.my_team_users(uuid), public.row_allowed(uuid,text,text,uuid,uuid[]), public.has_perm(uuid,text,text), public.my_permissions(uuid), public.can_record(uuid,text,boolean) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.my_role(uuid), public.my_scope(uuid,text,text), public.my_team_users(uuid), public.row_allowed(uuid,text,text,uuid,uuid[]), public.has_perm(uuid,text,text), public.my_permissions(uuid), public.can_record(uuid,text,boolean) TO authenticated;