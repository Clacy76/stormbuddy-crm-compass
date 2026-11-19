-- Company-owner authority for crews, vendors, assignments, approvals and tax/payment details.
-- Read-only workflow access is deliberately separate from management authority.

CREATE OR REPLACE FUNCTION public.default_scope(_role text, _area text, _action text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN _role = 'owner' THEN 'company'
    WHEN _role = 'admin' THEN CASE WHEN _area IN ('admin','integrations') THEN 'company' ELSE 'none' END
    WHEN _role = 'sales_manager' THEN CASE
      WHEN _area IN ('leads','customers','appointments','messages','health_reports','proposals') THEN 'team'
      WHEN _area = 'jobs' THEN CASE WHEN _action IN ('view','export') THEN 'team' ELSE 'none' END
      WHEN _area = 'campaigns' THEN 'company'
      WHEN _area = 'schedule' THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      WHEN _area = 'vendors' THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      WHEN _area = 'commissions' THEN CASE WHEN _action IN ('view','export') THEN 'team' ELSE 'none' END
      ELSE 'none' END
    WHEN _role = 'sales' THEN CASE
      WHEN _area IN ('leads','customers','appointments','messages','health_reports','proposals') THEN CASE WHEN _action IN ('view','create','edit','export') THEN 'own' ELSE 'none' END
      WHEN _area = 'jobs' THEN CASE WHEN _action = 'view' THEN 'own' ELSE 'none' END
      WHEN _area = 'commissions' THEN CASE WHEN _action IN ('view','export') THEN 'own' ELSE 'none' END
      WHEN _area IN ('schedule','campaigns') THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      WHEN _area = 'vendors' THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      ELSE 'none' END
    WHEN _role = 'pm' THEN CASE
      WHEN _area = 'jobs' THEN CASE WHEN _action IN ('view','create','edit','export','approve') THEN 'assigned' ELSE 'none' END
      WHEN _area IN ('customers','appointments','messages','health_reports') THEN CASE WHEN _action IN ('view','create','edit') THEN 'assigned' ELSE 'none' END
      WHEN _area IN ('schedule','purchasing') THEN CASE WHEN _action = 'delete' THEN 'none' ELSE 'company' END
      WHEN _area = 'vendors' THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      WHEN _area = 'job_costs' THEN CASE WHEN _action IN ('view','edit') THEN 'assigned' ELSE 'none' END
      WHEN _area = 'campaigns' THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      ELSE 'none' END
    WHEN _role = 'office' THEN CASE
      WHEN _area IN ('leads','customers','jobs','appointments','messages','proposals','accounting','schedule') THEN 'company'
      WHEN _area = 'vendors' THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      WHEN _area IN ('health_reports','purchasing','campaigns','job_costs') THEN CASE WHEN _action IN ('view','export') THEN 'company' ELSE 'none' END
      ELSE 'none' END
    WHEN _role = 'crew' THEN CASE
      WHEN _area = 'jobs' THEN CASE WHEN _action IN ('view','edit') THEN 'assigned' ELSE 'none' END
      WHEN _area = 'health_reports' THEN CASE WHEN _action IN ('view','create') THEN 'assigned' ELSE 'none' END
      WHEN _area = 'schedule' THEN CASE WHEN _action = 'view' THEN 'company' ELSE 'none' END
      ELSE 'none' END
    ELSE 'none' END
$$;

-- Saved role overrides may narrow vendor visibility, but can never grant management.
CREATE OR REPLACE FUNCTION public.my_scope(_company uuid,_area text,_action text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT CASE
    WHEN NOT public.account_operational(_company) OR r.role IS NULL THEN 'none'
    WHEN r.role='owner' THEN 'company'
    WHEN r.area = 'vendors' AND r.action <> 'view' THEN 'none'
    ELSE coalesce((SELECT scope FROM public.role_permissions p WHERE p.company_id=_company AND p.role=r.role AND p.area=r.area AND p.action=r.action),public.default_scope(r.role,r.area,r.action))
  END
  FROM (SELECT public.my_role(_company) AS role, _area AS area, _action AS action) r
$$;

-- A non-owner can see a crew assignment only for an approved vendor and a job
-- they may already read. Owners retain the complete management view.
CREATE OR REPLACE FUNCTION public.can_view_crew_assignment(_company uuid, _crew uuid, _job text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.has_company_role(_company, ARRAY['owner']) OR (
    public.account_operational(_company)
    AND EXISTS (SELECT 1 FROM public.crews c WHERE c.company_id=_company AND c.id=_crew AND c.active AND c.credentials_verified)
    AND EXISTS (SELECT 1 FROM public.crm_records r WHERE r.company_id=_company AND r.kind='jobs' AND r.rec_id=_job
      AND public.row_allowed(r.company_id,'jobs','view',r.owner_id,r.assignees))
  )
$$;
REVOKE ALL ON FUNCTION public.can_view_crew_assignment(uuid,uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_view_crew_assignment(uuid,uuid,text) TO authenticated, service_role;

-- One safe directory lookup for workflows and Stormy. The base table remains
-- owner-readable only, so direct API calls cannot retrieve private fields.
CREATE OR REPLACE FUNCTION public.list_company_vendors(_company uuid)
RETURNS TABLE (
  id uuid, company_id uuid, name text, leader text, email text, phone text,
  trade text, service_area text, crew_size integer, created_by uuid,
  created_at timestamptz, categories text[], source text, source_id text,
  marketplace jsonb, notes text, preferred boolean, active boolean,
  website text, license_info text, insurance_info text, credentials_verified boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE v_owner boolean;
BEGIN
  IF NOT public.account_operational(_company) OR public.my_role(_company) IS NULL THEN
    RAISE EXCEPTION 'You are not an active member of this company';
  END IF;
  v_owner := public.has_company_role(_company, ARRAY['owner']);
  IF NOT v_owner AND NOT (
    public.has_perm(_company,'vendors','view') OR public.has_perm(_company,'jobs','view') OR public.has_perm(_company,'schedule','view')
  ) THEN
    RAISE EXCEPTION 'Your role does not have an approved-vendor workflow';
  END IF;
  RETURN QUERY
    SELECT c.id,c.company_id,c.name,c.leader,c.email,c.phone,c.trade,c.service_area,c.crew_size,
      CASE WHEN v_owner THEN c.created_by ELSE NULL::uuid END,c.created_at,c.categories,c.source,c.source_id,c.marketplace,
      CASE WHEN v_owner THEN c.notes ELSE ''::text END,c.preferred,c.active,c.website,
      CASE WHEN v_owner THEN c.license_info ELSE ''::text END,
      CASE WHEN v_owner THEN c.insurance_info ELSE ''::text END,c.credentials_verified
    FROM public.crews c
    WHERE c.company_id=_company AND (v_owner OR (c.active AND c.credentials_verified))
    ORDER BY c.preferred DESC,c.name;
END
$$;
REVOKE ALL ON FUNCTION public.list_company_vendors(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.list_company_vendors(uuid) TO authenticated, service_role;
COMMENT ON FUNCTION public.list_company_vendors(uuid) IS 'Owner: full same-company directory. Other authorized workflow users: active owner-verified vendors only, with private notes/license/insurance details blanked.';

DROP POLICY IF EXISTS "view crews" ON public.crews;
DROP POLICY IF EXISTS "add crews" ON public.crews;
DROP POLICY IF EXISTS "edit crews" ON public.crews;
DROP POLICY IF EXISTS "delete crews" ON public.crews;
CREATE POLICY "owner views crews and vendors" ON public.crews FOR SELECT TO authenticated USING (public.has_company_role(company_id,ARRAY['owner']));
CREATE POLICY "owner adds crews and vendors" ON public.crews FOR INSERT TO authenticated WITH CHECK (public.has_company_role(company_id,ARRAY['owner']) AND created_by=auth.uid());
CREATE POLICY "owner edits crews and vendors" ON public.crews FOR UPDATE TO authenticated USING (public.has_company_role(company_id,ARRAY['owner'])) WITH CHECK (public.has_company_role(company_id,ARRAY['owner']));
CREATE POLICY "owner deletes crews and vendors" ON public.crews FOR DELETE TO authenticated USING (public.has_company_role(company_id,ARRAY['owner']));

DROP POLICY IF EXISTS "view assignments" ON public.crew_assignments;
DROP POLICY IF EXISTS "add assignments" ON public.crew_assignments;
DROP POLICY IF EXISTS "edit assignments" ON public.crew_assignments;
DROP POLICY IF EXISTS "delete assignments" ON public.crew_assignments;
CREATE POLICY "view approved assignments for authorized jobs" ON public.crew_assignments FOR SELECT TO authenticated USING (public.can_view_crew_assignment(company_id,crew_id,job_rec_id));
CREATE POLICY "owner adds crew assignments" ON public.crew_assignments FOR INSERT TO authenticated WITH CHECK (
  public.has_company_role(company_id,ARRAY['owner']) AND created_by=auth.uid()
  AND EXISTS (SELECT 1 FROM public.crews c WHERE c.id=crew_id AND c.company_id=company_id AND c.active AND c.credentials_verified)
  AND EXISTS (SELECT 1 FROM public.crm_records r WHERE r.company_id=company_id AND r.kind='jobs' AND r.rec_id=job_rec_id)
);
CREATE POLICY "owner edits crew assignments" ON public.crew_assignments FOR UPDATE TO authenticated USING (public.has_company_role(company_id,ARRAY['owner'])) WITH CHECK (public.has_company_role(company_id,ARRAY['owner']));
CREATE POLICY "owner deletes crew assignments" ON public.crew_assignments FOR DELETE TO authenticated USING (public.has_company_role(company_id,ARRAY['owner']));

DROP POLICY IF EXISTS "view crew access" ON public.crew_access;
DROP POLICY IF EXISTS "revoke crew access" ON public.crew_access;
CREATE POLICY "owner views crew access" ON public.crew_access FOR SELECT TO authenticated USING (public.has_company_role(company_id,ARRAY['owner']));
CREATE POLICY "owner revokes crew access" ON public.crew_access FOR UPDATE TO authenticated USING (public.has_company_role(company_id,ARRAY['owner'])) WITH CHECK (public.has_company_role(company_id,ARRAY['owner']));

DROP POLICY IF EXISTS "view crew messages" ON public.crew_messages;
DROP POLICY IF EXISTS "contractor replies" ON public.crew_messages;
CREATE POLICY "view crew messages for authorized jobs" ON public.crew_messages FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.crew_assignments a WHERE a.id=assignment_id AND a.company_id=company_id AND public.can_view_crew_assignment(a.company_id,a.crew_id,a.job_rec_id))
);
CREATE POLICY "owner replies to crews" ON public.crew_messages FOR INSERT TO authenticated WITH CHECK (
  sender='contractor' AND created_by=auth.uid() AND public.has_company_role(company_id,ARRAY['owner'])
  AND EXISTS (SELECT 1 FROM public.crew_assignments a WHERE a.id=assignment_id AND a.company_id=company_id)
);

DROP POLICY IF EXISTS "view material requests" ON public.crew_material_requests;
DROP POLICY IF EXISTS "approvers review requests" ON public.crew_material_requests;
CREATE POLICY "view material requests for authorized jobs" ON public.crew_material_requests FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.crew_assignments a WHERE a.id=assignment_id AND a.company_id=company_id AND public.can_view_crew_assignment(a.company_id,a.crew_id,a.job_rec_id))
);
CREATE POLICY "owner reviews material requests" ON public.crew_material_requests FOR UPDATE TO authenticated USING (public.has_company_role(company_id,ARRAY['owner'])) WITH CHECK (public.has_company_role(company_id,ARRAY['owner']));

DROP POLICY IF EXISTS "job viewers read crew photos" ON storage.objects;
CREATE POLICY "authorized job viewers read crew photos" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id='field-photos' AND (storage.foldername(name))[2]='crew'
  AND EXISTS (SELECT 1 FROM public.crew_assignments a WHERE a.id::text=(storage.foldername(name))[3] AND public.can_view_crew_assignment(a.company_id,a.crew_id,a.job_rec_id))
);

-- The legacy CRM vendor path is not an alternate unverified directory or import channel.
DROP POLICY IF EXISTS "view allowed crm records" ON public.crm_records;
DROP POLICY IF EXISTS "create allowed crm records" ON public.crm_records;
DROP POLICY IF EXISTS "edit allowed crm records" ON public.crm_records;
DROP POLICY IF EXISTS "delete allowed crm records" ON public.crm_records;
CREATE POLICY "view allowed crm records" ON public.crm_records FOR SELECT TO authenticated USING (
  CASE WHEN kind='vendors' THEN public.has_company_role(company_id,ARRAY['owner']) ELSE public.row_allowed(company_id,kind,'view',owner_id,assignees) END
);
CREATE POLICY "create allowed crm records" ON public.crm_records FOR INSERT TO authenticated WITH CHECK (
  CASE WHEN kind='vendors' THEN public.has_company_role(company_id,ARRAY['owner']) ELSE public.row_allowed(company_id,kind,'create',owner_id,assignees) END
);
CREATE POLICY "edit allowed crm records" ON public.crm_records FOR UPDATE TO authenticated USING (
  CASE WHEN kind='vendors' THEN public.has_company_role(company_id,ARRAY['owner']) ELSE public.row_allowed(company_id,kind,'edit',owner_id,assignees) END
) WITH CHECK (
  CASE WHEN kind='vendors' THEN public.has_company_role(company_id,ARRAY['owner']) ELSE public.row_allowed(company_id,kind,'edit',owner_id,assignees) END
);
CREATE POLICY "delete allowed crm records" ON public.crm_records FOR DELETE TO authenticated USING (
  CASE WHEN kind='vendors' THEN public.has_company_role(company_id,ARRAY['owner']) ELSE public.row_allowed(company_id,kind,'delete',owner_id,assignees) END
);

-- W-9s, tax IDs and recipient-delivery details are owner-only at both API and server layers.
DROP POLICY IF EXISTS contractor_tax_select ON public.contractor_tax;
DROP POLICY IF EXISTS contractor_tax_insert ON public.contractor_tax;
DROP POLICY IF EXISTS contractor_tax_update ON public.contractor_tax;
CREATE POLICY contractor_tax_select ON public.contractor_tax FOR SELECT TO authenticated USING (public.has_company_role(company_id,ARRAY['owner']));
CREATE POLICY contractor_tax_insert ON public.contractor_tax FOR INSERT TO authenticated WITH CHECK (public.has_company_role(company_id,ARRAY['owner']));
CREATE POLICY contractor_tax_update ON public.contractor_tax FOR UPDATE TO authenticated USING (public.has_company_role(company_id,ARRAY['owner'])) WITH CHECK (public.has_company_role(company_id,ARRAY['owner']));