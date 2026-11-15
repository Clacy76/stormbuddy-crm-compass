CREATE OR REPLACE FUNCTION public.open_platform_crm()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Super admin required'; END IF;

  PERFORM pg_advisory_xact_lock(hashtext('platform-crm:' || auth.uid()::text));

  SELECT m.company_id INTO cid
  FROM public.company_members m
  JOIN public.companies c ON c.id = m.company_id
  WHERE m.user_id = auth.uid() AND NOT c.is_sandbox
  ORDER BY CASE WHEN m.role = 'owner' THEN 0 ELSE 1 END, m.created_at
  LIMIT 1;

  IF cid IS NULL THEN
    INSERT INTO public.companies(name, created_by)
    VALUES ('StormBuddy Owner Workspace', auth.uid())
    RETURNING id INTO cid;

    INSERT INTO public.company_members(company_id, user_id, role)
    VALUES (cid, auth.uid(), 'owner');

    INSERT INTO public.platform_admin_audit(actor, action, target_user, target_email, details)
    SELECT auth.uid(), 'platform_crm_workspace_created', auth.uid(), u.email,
      jsonb_build_object('company_id', cid, 'company_name', 'StormBuddy Owner Workspace')
    FROM auth.users u WHERE u.id = auth.uid();
  END IF;

  RETURN cid;
END;
$$;

REVOKE ALL ON FUNCTION public.open_platform_crm() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_platform_crm() TO authenticated;