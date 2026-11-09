ALTER TABLE public.platform_admin_audit
 ADD COLUMN actor_source text NOT NULL DEFAULT 'local',
 ADD COLUMN remote_actor_id text, ADD COLUMN remote_actor_email text, ADD COLUMN remote_actor_aal text;
ALTER TABLE public.platform_admin_audit ALTER COLUMN actor DROP NOT NULL;
ALTER TABLE public.platform_admin_audit ADD CONSTRAINT platform_admin_audit_actor_check CHECK (
 (actor_source='local' AND actor IS NOT NULL AND remote_actor_id IS NULL)
 OR (actor_source='renquest_hub' AND actor IS NULL AND remote_actor_id IS NOT NULL AND remote_actor_email IS NOT NULL AND remote_actor_aal='aal2'));
COMMENT ON COLUMN public.platform_admin_audit.actor IS 'Local acting user; NULL only when actor_source=renquest_hub (remote verified hub actor recorded in remote_actor_*).';
CREATE OR REPLACE FUNCTION public.renquest_apply_access(_request_id text,_idem text,_key_id text,_action text,_email text,_role text,_tenant text,_actor jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE prev jsonb; target uuid; temail text; cur record; mem record; crole text; cid uuid; res jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(91427001);
 SELECT result INTO prev FROM public.renquest_access_requests WHERE request_id=_request_id OR idempotency_key=_idem LIMIT 1;
 IF prev IS NOT NULL THEN RETURN prev || '{"replayed":true}'::jsonb; END IF;
 IF _action NOT IN ('grant','change','revoke') THEN RAISE EXCEPTION 'unsupported action'; END IF;
 IF _role NOT IN ('admin','manager','viewer') THEN RAISE EXCEPTION 'unsupported role'; END IF;
 IF coalesce(_actor->>'aal','')<>'aal2' THEN RAISE EXCEPTION 'actor MFA (aal2) required'; END IF;
 IF coalesce(_actor->>'user_id','')='' OR coalesce(_actor->>'email','')='' THEN RAISE EXCEPTION 'actor identity required'; END IF;
 SELECT id,email INTO target,temail FROM auth.users WHERE lower(email)=lower(trim(_email)) AND email_confirmed_at IS NOT NULL;
 IF target IS NULL THEN RAISE EXCEPTION 'no verified account for target email'; END IF;
 IF _tenant='all' THEN
  SELECT * INTO cur FROM public.platform_roles WHERE user_id=target;
  IF cur.is_owner THEN RAISE EXCEPTION 'platform owner cannot be changed remotely'; END IF;
  IF _action='revoke' THEN
   IF cur.role='super_admin' AND (SELECT count(*) FROM public.platform_roles WHERE role='super_admin')<=1 THEN RAISE EXCEPTION 'cannot remove the last super admin'; END IF;
   DELETE FROM public.platform_roles WHERE user_id=target;
  ELSE
   IF _role='manager' THEN RAISE EXCEPTION 'role manager is not supported for tenant all'; END IF;
   crole := CASE _role WHEN 'admin' THEN 'super_admin' ELSE 'partner' END;
   IF cur.role='super_admin' AND crole<>'super_admin' AND (SELECT count(*) FROM public.platform_roles WHERE role='super_admin')<=1 THEN RAISE EXCEPTION 'cannot remove the last super admin'; END IF;
   INSERT INTO public.platform_roles(user_id,role,granted_by,is_owner) VALUES(target,crole,NULL,false)
    ON CONFLICT(user_id) DO UPDATE SET role=excluded.role,granted_by=NULL,granted_at=now();
  END IF;
  INSERT INTO public.platform_admin_audit(actor,actor_source,remote_actor_id,remote_actor_email,remote_actor_aal,action,target_user,target_email,details) VALUES(NULL,'renquest_hub',_actor->>'user_id',lower(_actor->>'email'),_actor->>'aal','renquest:'||_action,target,temail,jsonb_build_object('request_id',_request_id,'role',_role,'mapped',crole,'previous_role',cur.role,'hub_actor',_actor));
 ELSE
  BEGIN cid := _tenant::uuid; EXCEPTION WHEN others THEN RAISE EXCEPTION 'unknown tenant'; END;
  IF NOT EXISTS(SELECT 1 FROM public.companies WHERE id=cid) THEN RAISE EXCEPTION 'unknown tenant'; END IF;
  SELECT * INTO mem FROM public.company_members WHERE company_id=cid AND user_id=target;
  IF mem.role='owner' THEN RAISE EXCEPTION 'company owner cannot be changed remotely'; END IF;
  IF _action='revoke' THEN
   DELETE FROM public.company_members WHERE company_id=cid AND user_id=target;
  ELSE
   IF _role='viewer' THEN RAISE EXCEPTION 'role viewer is not supported for company tenants'; END IF;
   crole := CASE _role WHEN 'admin' THEN 'admin' ELSE 'sales_manager' END;
   IF mem.user_id IS NULL THEN INSERT INTO public.company_members(company_id,user_id,role) VALUES(cid,target,crole);
   ELSE UPDATE public.company_members SET role=crole WHERE company_id=cid AND user_id=target; END IF;
  END IF;
  INSERT INTO public.platform_admin_audit(actor,actor_source,remote_actor_id,remote_actor_email,remote_actor_aal,action,target_user,target_email,details) VALUES(NULL,'renquest_hub',_actor->>'user_id',lower(_actor->>'email'),_actor->>'aal','renquest:'||_action,target,temail,jsonb_build_object('request_id',_request_id,'tenant',cid,'role',_role,'mapped',crole,'previous_role',mem.role,'hub_actor',_actor));
 END IF;
 res := jsonb_build_object('ok',true,'request_id',_request_id);
 INSERT INTO public.renquest_access_requests VALUES(_request_id,_idem,_key_id,_action,lower(_email),_role,_tenant,_actor,res,now());
 UPDATE public.renquest_connection SET last_grant_at=now(),updated_at=now() WHERE key_id=_key_id;
 RETURN res;
END $$;