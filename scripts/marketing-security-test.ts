import {createClient} from '@supabase/supabase-js';
const url=process.env['SUPABASE_URL'], key=process.env['SUPABASE_PUBLISHABLE_KEY'], secret=process.env['SUPABASE_SERVICE_ROLE_KEY'];
if(!url||!key||!secret)throw new Error('Test setup unavailable');
const client=(k:string)=>createClient(url,k,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>{const h=new Headers(init?.headers);if(k.startsWith('sb_')&&h.get('Authorization')===`Bearer ${k}`)h.delete('Authorization');h.set('apikey',k);return fetch(input,{...init,headers:h});}}});
const admin=client(secret);const userIds:string[]=[];const companies:string[]=[];
const check=(ok:unknown,name:string)=>{if(!ok)throw new Error(`FAIL ${name}`);console.log(`PASS ${name}`);};
try{
 const sessions=[];
 for(const role of ['owner','other','rep']){
  const email=`marketing-qa-${role}-${crypto.randomUUID()}@example.com`,password=crypto.randomUUID();
  const u=await admin.auth.admin.createUser({email,password,email_confirm:true});if(!u.data.user||u.error)throw new Error('Fixture user failed');userIds.push(u.data.user.id);
  const c=client(key);if((await c.auth.signInWithPassword({email,password})).error)throw new Error('Fixture session failed');sessions.push(c);
 }
 const [owner,other,rep]=sessions;if(!owner||!other||!rep)throw new Error('Fixture session missing');
 const id=crypto.randomUUID();companies.push(id);
 check(!(await admin.from('companies').insert({id,name:'Marketing isolation QA',created_by:userIds[0]})).error,'isolated fixture company');
 check(!(await admin.from('company_members').insert([{company_id:id,user_id:userIds[0],role:'owner'},{company_id:id,user_id:userIds[2],role:'sales'}])).error,'fixture membership');
 const saved=await owner.from('marketing_content').insert({company_id:id,kind:'blog',title:'QA isolated original draft',body:'Original roofing maintenance advice.',source:'manual'}).select('*').single();if(saved.error||!saved.data)throw new Error(saved.error?.message??'Save failed');const row=saved.data;
 check(row.revision===1,'first revision created');
 check((await other.from('marketing_content').select('id').eq('id',row.id)).data?.length===0,'other tenant cannot read');
 check((await other.from('marketing_content').update({body:'Attack'}).eq('id',row.id).select('id')).data?.length===0,'other tenant cannot edit');
 check(!!(await owner.from('marketing_addon_entitlements').insert({company_id:id,package:'starter',status:'active',environment:'live',verified_event_id:'forged'})).error,'owner cannot forge paid entitlement');
 check(!!(await owner.rpc('reserve_marketing_ai',{_company:id,_request:crypto.randomUUID(),_kind:'blog'})).error,'missing paid entitlement blocks AI');
 const checks={facts:true,rights:true,privacy:true,platform:true,disclosure:true};
 check(!!(await owner.from('marketing_content').update({status:'approved',review_checks:{}}).eq('id',row.id)).error,'incomplete approval rejected');
 const repAttempt=await rep.from('marketing_content').update({status:'approved',review_checks:checks}).eq('id',row.id).select('id');check(!!repAttempt.error||repAttempt.data?.length===0,'rep cannot approve');
 const approved=await owner.from('marketing_content').update({status:'approved',review_checks:checks}).eq('id',row.id).select('*').single();check(!approved.error&&approved.data?.approved_revision===1,'owner approves exact saved revision');
 const edited=await owner.from('marketing_content').update({body:'Revised original roofing maintenance advice.'}).eq('id',row.id).eq('revision',1).select('*').single();check(!edited.error&&edited.data?.revision===2&&edited.data?.status==='draft'&&edited.data?.approved_revision===null,'edit creates revision and removes approval');
 check((await owner.from('marketing_content').update({body:'Stale edit'}).eq('id',row.id).eq('revision',1).select('id')).data?.length===0,'stale version cannot overwrite');
 check((await owner.from('marketing_content_versions').select('revision').eq('content_id',row.id)).data?.length===2,'two immutable historical versions');
 const tamper=await owner.from('marketing_content_versions').update({snapshot:{body:'tampered'}}).eq('content_id',row.id).select('id');check(!!tamper.error||tamper.data?.length===0,'history tampering denied');
 check((await other.from('marketing_content_versions').select('id').eq('content_id',row.id)).data?.length===0,'other tenant cannot read versions');
 await owner.from('marketing_content').update({body:'Hail hit this community yesterday.',facts:''}).eq('id',row.id);
 check(!!(await owner.from('marketing_content').update({status:'approved',review_checks:checks}).eq('id',row.id)).error,'weather approval blocked without evidence');
 const entitlement=await admin.from('marketing_addon_entitlements').insert({company_id:id,package:'starter',status:'active',environment:'live',verified_event_id:`QA-${crypto.randomUUID()}`,paid_through:'2099-01-01T00:00:00Z'});check(!entitlement.error,'synthetic paid entitlement fixture');
 const request=crypto.randomUUID();
 const reserve1=await owner.rpc('reserve_marketing_ai',{_company:id,_request:request,_kind:'blog'});check(!reserve1.error&&!!reserve1.data,'first Starter blog reservation');
 check(!!(await owner.rpc('reserve_marketing_ai',{_company:id,_request:request,_kind:'blog'})).error,'same request cannot reserve twice');
 check(!(await owner.rpc('reserve_marketing_ai',{_company:id,_request:crypto.randomUUID(),_kind:'blog'})).error,'second Starter blog reservation');
 check(!!(await owner.rpc('reserve_marketing_ai',{_company:id,_request:crypto.randomUUID(),_kind:'blog'})).error,'third Starter blog blocked at exact two allowance');
 await admin.from('marketing_addon_entitlements').update({package:'pro'}).eq('company_id',id);
 check(!(await owner.rpc('reserve_marketing_ai',{_company:id,_request:crypto.randomUUID(),_kind:'blog'})).error,'third Pro blog allowed');
 check(!(await owner.rpc('reserve_marketing_ai',{_company:id,_request:crypto.randomUUID(),_kind:'blog'})).error,'fourth Pro blog allowed');
 check(!!(await owner.rpc('reserve_marketing_ai',{_company:id,_request:crypto.randomUUID(),_kind:'blog'})).error,'fifth Pro blog blocked at exact four allowance');
 await admin.from('marketing_addon_entitlements').update({package:'growth'}).eq('company_id',id);
 check(!!(await owner.rpc('reserve_marketing_ai',{_company:id,_request:crypto.randomUUID(),_kind:'blog'})).error,'Growth does not invent blog allowance');
 console.log('No AI inference, external posting or charges performed');
}finally{
 for(const id of companies){for(const table of ['marketing_ai_runs','marketing_content','marketing_brand','marketing_addon_entitlements','marketing_events']){const r=await admin.from(table).delete().eq('company_id',id);if(r.error)throw new Error(`Cleanup failed: ${table}`);}const removed=await admin.from('companies').delete().eq('id',id);if(removed.error&&removed.error.message!=='A company needs at least one owner')throw new Error('Company cleanup failed');if(removed.error)console.log('Empty synthetic tenant retained by existing last-owner safeguard');}
 for(const id of userIds){const removed=await admin.auth.admin.deleteUser(id);if(removed.error)throw new Error('User cleanup failed');}
 console.log('Synthetic records and accounts cleaned');
}
