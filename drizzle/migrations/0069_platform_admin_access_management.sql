ALTER TABLE public.platform_roles ADD COLUMN IF NOT EXISTS is_owner boolean NOT NULL DEFAULT false;
UPDATE public.platform_roles r SET is_owner=true FROM auth.users u WHERE u.id=r.user_id AND lower(u.email)='mrlacystoyotas@gmail.com' AND u.email_confirmed_at IS NOT NULL AND r.role='super_admin';
ALTER TABLE public.platform_admin_audit ADD COLUMN IF NOT EXISTS target_email text, ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE public.platform_admin_invites (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text NOT NULL,
 role text NOT NULL CHECK (role IN ('super_admin','partner')),
 token_hash text NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL,
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 accepted_at timestamptz, accepted_by uuid, revoked_at timestamptz
);
GRANT SELECT ON public.platform_admin_invites TO authenticated;
GRANT ALL ON public.platform_admin_invites TO service_role;
ALTER TABLE public.platform_admin_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Super admins read admin invites" ON public.platform_admin_invites FOR SELECT TO authenticated USING (public.is_super_admin());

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
END $$;

CREATE OR REPLACE FUNCTION public.list_platform_admins() RETURNS TABLE(user_id uuid,email text,role text,is_owner boolean,granted_at timestamptz,granted_by_email text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
 RETURN QUERY SELECT r.user_id,u.email::text,r.role,r.is_owner,r.granted_at,g.email::text FROM public.platform_roles r JOIN auth.users u ON u.id=r.user_id LEFT JOIN auth.users g ON g.id=r.granted_by ORDER BY r.is_owner DESC,r.role,u.email;
END $$;

CREATE OR REPLACE FUNCTION public.create_platform_invite(_email text,_role text,_days integer DEFAULT 7) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE raw text; e text:=lower(trim(_email));
BEGIN
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF _role NOT IN ('super_admin','partner') THEN RAISE EXCEPTION 'Invalid role'; END IF;
 IF e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Invalid email'; END IF;
 IF _days<1 OR _days>14 THEN RAISE EXCEPTION 'Invite must expire within 1-14 days'; END IF;
 UPDATE public.platform_admin_invites SET revoked_at=now() WHERE lower(email)=e AND accepted_at IS NULL AND revoked_at IS NULL;
 raw:=encode(extensions.gen_random_bytes(32),'hex');
 INSERT INTO public.platform_admin_invites(email,role,token_hash,expires_at,created_by) VALUES(e,_role,encode(extensions.digest(raw,'sha256'),'hex'),now()+make_interval(days=>_days),auth.uid());
 INSERT INTO public.platform_admin_audit(actor,action,target_email,details) VALUES(auth.uid(),'invite:create',e,jsonb_build_object('role',_role,'days',_days));
 RETURN raw;
END $$;

CREATE OR REPLACE FUNCTION public.revoke_platform_invite(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e text;
BEGIN
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
 UPDATE public.platform_admin_invites SET revoked_at=now() WHERE id=_id AND accepted_at IS NULL AND revoked_at IS NULL RETURNING email INTO e;
 IF e IS NULL THEN RAISE EXCEPTION 'Invite is not pending'; END IF;
 INSERT INTO public.platform_admin_audit(actor,action,target_email) VALUES(auth.uid(),'invite:revoke',e);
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
 RETURN inv.role;
END $$;

REVOKE ALL ON FUNCTION public.list_platform_admins() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.create_platform_invite(text,text,integer) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.revoke_platform_invite(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.accept_platform_invite(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.list_platform_admins() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_platform_invite(text,text,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_platform_invite(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_platform_invite(text) TO authenticated;