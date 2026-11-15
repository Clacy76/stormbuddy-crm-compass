CREATE OR REPLACE FUNCTION public.reconcile_platform_access(_target uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid := auth.uid();
  assigned text;
  target_email text;
  cleared integer;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF actor <> _target AND NOT public.is_super_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  SELECT role INTO assigned FROM public.platform_roles WHERE user_id = _target;
  IF assigned IS NULL THEN RAISE EXCEPTION 'Platform access is not assigned'; END IF;

  UPDATE public.crm_access_requests
  SET status = 'withdrawn', decided_by = actor, decided_at = now(),
    decision_note = 'Platform access is already assigned; separate company approval is not required.'
  WHERE user_id = _target AND status = 'pending';
  GET DIAGNOSTICS cleared = ROW_COUNT;

  IF cleared > 0 THEN
    SELECT email INTO target_email FROM auth.users WHERE id = _target;
    INSERT INTO public.platform_admin_audit(actor, action, target_user, target_email, details)
    VALUES (actor, 'platform_access_request_reconciled', _target, target_email,
      jsonb_build_object('role', assigned, 'withdrawn_company_requests', cleared));
  END IF;
  RETURN cleared;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_platform_access_invites()
RETURNS TABLE(
  id uuid, email text, role text, expires_at timestamptz, created_at timestamptz,
  accepted_at timestamptz, revoked_at timestamptz, user_id uuid,
  verified boolean, display_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  RETURN QUERY
  SELECT i.id, i.email::text, i.role, i.expires_at, i.created_at, i.accepted_at,
    i.revoked_at, u.id, (u.email_confirmed_at IS NOT NULL), p.display_name
  FROM public.platform_admin_invites i
  LEFT JOIN auth.users u ON lower(u.email) = lower(i.email)
  LEFT JOIN public.profiles p ON p.id = u.id
  ORDER BY i.created_at DESC
  LIMIT 50;
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_platform_access(_email text,_role text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE target uuid; cur record; temail text;
BEGIN
 PERFORM pg_advisory_xact_lock(91427001);
 IF NOT EXISTS(SELECT 1 FROM public.platform_roles WHERE user_id=auth.uid() AND role='super_admin') THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF _role NOT IN ('super_admin','partner','revoke') THEN RAISE EXCEPTION 'Invalid role'; END IF;
 SELECT id,email INTO target,temail FROM auth.users WHERE lower(email)=lower(trim(_email)) AND email_confirmed_at IS NOT NULL;
 IF target IS NULL THEN RAISE EXCEPTION 'A verified existing login is required. Use an invite link for new admins.'; END IF;
 SELECT * INTO cur FROM public.platform_roles WHERE user_id=target;
 IF cur.is_owner AND _role<>'super_admin' THEN RAISE EXCEPTION 'The platform owner cannot be demoted or revoked here'; END IF;
 IF target=auth.uid() AND _role<>'super_admin' THEN RAISE EXCEPTION 'You cannot remove your own super admin access'; END IF;
 IF cur.role='super_admin' AND _role<>'super_admin' AND (SELECT count(*) FROM public.platform_roles WHERE role='super_admin')<=1 THEN RAISE EXCEPTION 'Cannot remove the last super admin'; END IF;
 IF _role='revoke' THEN DELETE FROM public.platform_roles WHERE user_id=target;
 ELSE INSERT INTO public.platform_roles(user_id,role,granted_by) VALUES(target,_role,auth.uid()) ON CONFLICT(user_id) DO UPDATE SET role=excluded.role,granted_by=excluded.granted_by,granted_at=now(); END IF;
 INSERT INTO public.platform_admin_audit(actor,action,target_user,target_email,details) VALUES(auth.uid(),'access:'||_role,target,temail,jsonb_build_object('previous_role',cur.role));
 IF _role <> 'revoke' THEN PERFORM public.reconcile_platform_access(target); END IF;
END $$;

CREATE OR REPLACE FUNCTION public.accept_platform_invite(_token text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE inv record; uemail text; confirmed boolean;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 PERFORM pg_advisory_xact_lock(91427001);
 SELECT email,email_confirmed_at IS NOT NULL INTO uemail,confirmed FROM auth.users WHERE id=auth.uid();
 IF NOT confirmed THEN RAISE EXCEPTION 'Verify your email before accepting'; END IF;
 SELECT * INTO inv FROM public.platform_admin_invites WHERE token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex') FOR UPDATE;
 IF inv.id IS NULL OR inv.revoked_at IS NOT NULL OR inv.accepted_at IS NOT NULL OR inv.expires_at<now() THEN RAISE EXCEPTION 'This invite is invalid, used, revoked or expired'; END IF;
 IF lower(uemail)<>lower(inv.email) THEN RAISE EXCEPTION 'This invite belongs to a different email address'; END IF;
 INSERT INTO public.platform_roles(user_id,role,granted_by) VALUES(auth.uid(),inv.role,inv.created_by)
  ON CONFLICT(user_id) DO UPDATE SET role=CASE WHEN platform_roles.role='super_admin' THEN 'super_admin' ELSE excluded.role END,granted_by=excluded.granted_by,granted_at=now();
 UPDATE public.platform_admin_invites SET accepted_at=now(),accepted_by=auth.uid() WHERE id=inv.id;
 INSERT INTO public.platform_admin_audit(actor,action,target_user,target_email,details) VALUES(auth.uid(),'invite:accept',auth.uid(),uemail,jsonb_build_object('role',inv.role,'invited_by',inv.created_by));
 PERFORM public.reconcile_platform_access(auth.uid());
 RETURN inv.role;
END $$;

REVOKE ALL ON FUNCTION public.reconcile_platform_access(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_platform_access_invites() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reconcile_platform_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_platform_access_invites() TO authenticated;
