-- Fixtures always rolled back: the block ends by raising, so nothing persists. Success = error text 'ALL RENQUEST DB CHECKS PASSED'.
-- Rolled-back fixtures for public.renquest_apply_access. Run: psql -f (whole file is one transaction, rolled back).
DO $$
DECLARE r jsonb; u1 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); cid uuid:=gen_random_uuid(); ok boolean; owner_id uuid; act jsonb:='{"user_id":"hub","email":"hub@x","aal":"aal2"}';
BEGIN
 INSERT INTO auth.users(id,email,email_confirmed_at,aud,role) VALUES(u1,'rq-t1@example.test',now(),'authenticated','authenticated'),(u2,'rq-t2@example.test',NULL,'authenticated','authenticated');
 INSERT INTO public.companies(id,name,created_by) VALUES(cid,'RQ Test Co',u1);
 INSERT INTO public.renquest_connection(key_id,handshake_ok_at) VALUES('rq_test',now());
 r:=public.renquest_apply_access('r1','i1','rq_test','grant','rq-t1@example.test','viewer','all',act);
 ASSERT (SELECT role FROM platform_roles WHERE user_id=u1)='partner','viewer->partner';
 ASSERT EXISTS(SELECT 1 FROM platform_admin_audit WHERE target_user=u1 AND actor IS NULL AND actor_source='renquest_hub' AND remote_actor_id='hub' AND remote_actor_email='hub@x' AND remote_actor_aal='aal2'),'remote actor audited truthfully';
 r:=public.renquest_apply_access('r1','i1','rq_test','grant','rq-t1@example.test','viewer','all',act);
 ASSERT r->>'replayed'='true','idempotent replay';
 r:=public.renquest_apply_access('r2','i2','rq_test','change','rq-t1@example.test','admin','all',act);
 ASSERT (SELECT role FROM platform_roles WHERE user_id=u1)='super_admin' AND NOT (SELECT is_owner FROM platform_roles WHERE user_id=u1),'admin->super_admin not owner';
 r:=public.renquest_apply_access('r3','i3','rq_test','grant','rq-t1@example.test','manager',cid::text,act);
 ASSERT (SELECT role FROM company_members WHERE user_id=u1 AND company_id=cid)='sales_manager','manager->sales_manager';
 r:=public.renquest_apply_access('r4','i4','rq_test','revoke','rq-t1@example.test','manager',cid::text,act);
 ASSERT NOT EXISTS(SELECT 1 FROM company_members WHERE user_id=u1 AND company_id=cid),'company revoke';
 r:=public.renquest_apply_access('r5','i5','rq_test','revoke','rq-t1@example.test','admin','all',act);
 ASSERT NOT EXISTS(SELECT 1 FROM platform_roles WHERE user_id=u1),'platform revoke';
 BEGIN PERFORM public.renquest_apply_access('r6','i6','rq_test','grant','rq-t2@example.test','viewer','all',act); ok:=false; EXCEPTION WHEN others THEN ok:=true; END; ASSERT ok,'unverified target refused';
 BEGIN PERFORM public.renquest_apply_access('r7','i7','rq_test','grant','rq-t1@example.test','admin','all','{"aal":"aal1"}'); ok:=false; EXCEPTION WHEN others THEN ok:=true; END; ASSERT ok,'no MFA refused';
 BEGIN PERFORM public.renquest_apply_access('r8','i8','rq_test','grant','rq-t1@example.test','admin',gen_random_uuid()::text,act); ok:=false; EXCEPTION WHEN others THEN ok:=true; END; ASSERT ok,'wrong tenant refused';
 BEGIN PERFORM public.renquest_apply_access('r11','i11','rq_test','grant','rq-t1@example.test','admin','all','{"aal":"aal2"}'); ok:=false; EXCEPTION WHEN others THEN ok:=true; END; ASSERT ok,'missing actor identity refused';
 BEGIN INSERT INTO platform_admin_audit(actor,action) VALUES(NULL,'forged'); ok:=false; EXCEPTION WHEN others THEN ok:=true; END; ASSERT ok,'local audit without actor refused';
 BEGIN PERFORM public.renquest_apply_access('r9','i9','rq_test','grant','rq-t1@example.test','owner','all',act); ok:=false; EXCEPTION WHEN others THEN ok:=true; END; ASSERT ok,'owner role refused';
 SELECT user_id INTO owner_id FROM platform_roles WHERE is_owner LIMIT 1;
 IF owner_id IS NOT NULL THEN
  BEGIN PERFORM public.renquest_apply_access('r10','i10','rq_test','revoke',(SELECT email FROM auth.users WHERE id=owner_id),'admin','all',act); ok:=false; EXCEPTION WHEN others THEN ok:=true; END; ASSERT ok,'owner protected';
 END IF;
 RAISE EXCEPTION 'ALL RENQUEST DB CHECKS PASSED (forced rollback)';
END $$;
