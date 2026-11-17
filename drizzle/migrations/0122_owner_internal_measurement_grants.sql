CREATE TABLE public.measurement_access_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'owner_internal' CHECK (kind = 'owner_internal'),
  scope text[] NOT NULL DEFAULT ARRAY['measurements','estimates'],
  reason text NOT NULL CHECK (length(trim(reason)) >= 10),
  granted_by uuid NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid,
  revoke_reason text
);
CREATE UNIQUE INDEX measurement_access_grants_one_active ON public.measurement_access_grants(company_id) WHERE revoked_at IS NULL;
GRANT SELECT ON public.measurement_access_grants TO authenticated;
GRANT ALL ON public.measurement_access_grants TO service_role;
ALTER TABLE public.measurement_access_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members or super admins read grants" ON public.measurement_access_grants FOR SELECT TO authenticated
  USING (public.is_member(company_id) OR public.is_super_admin());

CREATE OR REPLACE FUNCTION public.grant_owner_internal_measurement(_company uuid, _reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only a platform super-admin can grant internal measurement access'; END IF;
  IF NOT public.has_company_role(_company, ARRAY['owner']) THEN RAISE EXCEPTION 'You must be an owner of this company to grant it internal access'; END IF;
  IF public.is_sandbox_company(_company) THEN RAISE EXCEPTION 'Demo workspaces use sample measurements, not internal grants'; END IF;
  IF length(trim(coalesce(_reason,''))) < 10 THEN RAISE EXCEPTION 'Give a reason of at least 10 characters'; END IF;
  INSERT INTO public.measurement_access_grants(company_id, reason, granted_by) VALUES (_company, trim(_reason), auth.uid()) RETURNING id INTO _id;
  INSERT INTO public.access_audit(company_id, actor, action, detail) VALUES (_company, auth.uid(), 'measurement_grant.owner_internal.granted', trim(_reason));
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.revoke_owner_internal_measurement(_grant uuid, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _company uuid;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Only a platform super-admin can revoke internal measurement access'; END IF;
  UPDATE public.measurement_access_grants SET revoked_at = now(), revoked_by = auth.uid(), revoke_reason = nullif(trim(coalesce(_reason,'')),'')
    WHERE id = _grant AND revoked_at IS NULL RETURNING company_id INTO _company;
  IF _company IS NULL THEN RAISE EXCEPTION 'Grant not found or already revoked'; END IF;
  INSERT INTO public.access_audit(company_id, actor, action, detail) VALUES (_company, auth.uid(), 'measurement_grant.owner_internal.revoked', _reason);
END $$;
REVOKE ALL ON FUNCTION public.grant_owner_internal_measurement(uuid, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.revoke_owner_internal_measurement(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.grant_owner_internal_measurement(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_owner_internal_measurement(uuid, text) TO authenticated;