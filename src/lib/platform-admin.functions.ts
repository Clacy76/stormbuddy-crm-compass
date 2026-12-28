import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { canReadPlatform, canManagePlatform, requirePlatformSuperAdmin, summarizeStatuses } from './platform-admin';
import { effectiveControls } from './operational-controls';

export const getPlatformRole = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  const {data,error} = await context.supabase.from('platform_roles').select('role').eq('user_id',context.userId).maybeSingle();
  if(error) throw new Error('Unable to verify platform access');
  return canReadPlatform(data?.role) ? data?.role ?? null : null;
});

/** Opens the Partner Office walkthrough: the signed-in user's own platform role is read from the database on every call. */
export const verifyPartnerOfficeAccess = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  await requirePlatformSuperAdmin(context);
  return {allowed:true as const};
});

export const getPlatformOverview = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  const roleResult=await context.supabase.from('platform_roles').select('role').eq('user_id',context.userId).maybeSingle();
  if(roleResult.error || !canReadPlatform(roleResult.data?.role)) throw new Error('Platform administrator access required');
  const {supabaseAdmin: db}=await import('@/integrations/supabase/client.server');
  const since=new Date(Date.now()-30*86400000).toISOString();
  const [companies,users,members,records,events,billing,campaigns,qbo,requests,crmRequests,partnerInvites,hail,roles,audit,controls] = await Promise.all([
    db.from('companies').select('id,name,created_at').order('created_at',{ascending:false}),
    db.from('profiles').select('id',{count:'exact',head:true}),
    db.from('company_members').select('company_id',{count:'exact',head:true}),
    db.from('crm_records').select('rec_id',{count:'exact',head:true}),
    db.from('access_audit').select('action,at').gte('at',since).order('at',{ascending:false}).limit(1000),
    db.from('billing_entitlements').select('environment,status,product_area'),
    db.from('marketing_campaigns').select('status,actual_sent'),
    db.from('qbo_connections').select('status,last_success_at'),
    db.from('website_requests').select('id,company_id,kind,status,domain,created_at').order('created_at',{ascending:false}).limit(100),
    roleResult.data?.role==='super_admin' ? db.from('crm_access_requests').select('id',{count:'exact',head:true}).eq('status','pending') : Promise.resolve({count:0,error:null}),
    roleResult.data?.role==='super_admin' ? db.from('platform_admin_invites').select('id',{count:'exact',head:true}).is('accepted_at',null).is('revoked_at',null).gt('expires_at',new Date().toISOString()) : Promise.resolve({count:0,error:null}),
    db.from('hail_ingest').select('day,status,cells,updated_at').order('updated_at',{ascending:false}).limit(1),
    roleResult.data?.role==='super_admin' ? db.from('platform_roles').select('user_id,role,granted_at') : Promise.resolve({data:[],error:null}),
    roleResult.data?.role==='super_admin' ? db.from('platform_admin_audit').select('action,at').order('at',{ascending:false}).limit(30) : Promise.resolve({data:[],error:null}),
    db.from('platform_controls').select('scope,company_id,stormy_enabled,ai_enabled,account_enabled,reason,updated_at'),
  ]);
  for(const result of [companies,users,members,records,events,billing,campaigns,qbo,requests,crmRequests,partnerInvites,hail,roles,audit,controls]) if(result.error) throw new Error('Platform data could not be loaded');
  return {
    role:roleResult.data?.role, checkedAt:new Date().toISOString(),
    counts:{companies:companies.data?.length??0,users:users.count??0,memberships:members.count??0,records:records.count??0},
    companies:companies.data??[], activity:summarizeStatuses((events.data??[]).map(e=>({status:e.action}))), activityCapped:(events.data?.length??0)>=1000,
    subscriptions:{live:(billing.data??[]).filter(b=>b.environment==='live'&&b.product_area==='crm'),sandbox:(billing.data??[]).filter(b=>b.environment!=='live').length},
    campaigns:summarizeStatuses(campaigns.data??[]),sent:(campaigns.data??[]).reduce((n,c)=>n+c.actual_sent,0),
    accounting:summarizeStatuses(qbo.data??[]),lastAccountingSuccess:(qbo.data??[]).map(q=>q.last_success_at).filter((v):v is string=>Boolean(v)).sort().at(-1)??null,
    requests:roleResult.data?.role==='super_admin' ? requests.data??[] : [],requestStatuses:summarizeStatuses(requests.data??[]),hail:hail.data?.[0]??null,
    roles:roles.data??[],audit:audit.data??[],
    controls:controls.data??[],
    access:{companyPending:crmRequests.count??0,partnerPending:partnerInvites.count??0},
    setup:{billingBridge:Boolean(process.env['BILLING_BRIDGE_SECRET']),quickBooks:Boolean(process.env['QBO_CLIENT_ID']&&process.env['QBO_CLIENT_SECRET']),bulkEmail:Boolean(process.env['MARKETING_EMAIL_API_KEY'])},
  };
});

export const getAccountControls=createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator((d:{companyId:string})=>z.object({companyId:z.string().uuid()}).parse(d)).handler(async({data,context})=>{
 const member=await context.supabase.from('company_members').select('user_id').eq('company_id',data.companyId).eq('user_id',context.userId).maybeSingle();
 // Control rows remain readable for raw membership even while tenant data is suspended.
 const controls=await context.supabase.from('platform_controls').select('stormy_enabled,ai_enabled,account_enabled').in('scope',['global',data.companyId]);
 if(controls.error)throw new Error('Unable to verify account controls');
 if(!member.data){return {...effectiveControls(controls.data??[]),account_enabled:false};}
 return effectiveControls(controls.data??[]);
});
export const setPlatformControl=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((d)=>z.object({companyId:z.string().uuid().nullable(),control:z.enum(['stormy','ai','account']),enabled:z.boolean(),reason:z.string().trim().min(3).max(500)}).parse(d)).handler(async({data,context})=>{
 const args={_control:data.control,_enabled:data.enabled,_reason:data.reason};
 const result=data.companyId ? await context.supabase.rpc('set_platform_control',{...args,_company:data.companyId}) : await context.supabase.rpc('set_global_platform_control',args);
 if(result.error)throw new Error(result.error.message);
 return {saved:true};
});

export const managePlatformAccess = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input)=>z.object({email:z.string().email(),role:z.enum(['super_admin','partner','revoke'])}).parse(input)).handler(async ({data,context})=>{
  const role=await context.supabase.from('platform_roles').select('role').eq('user_id',context.userId).maybeSingle();
  if(role.error||!canManagePlatform(role.data?.role)) throw new Error('Super admin access required');
  const result=await context.supabase.rpc('manage_platform_access',{_email:data.email,_role:data.role});
  if(result.error) throw new Error(result.error.message);
  return {saved:true};
});
export const reconcilePlatformAccess=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((d)=>z.object({userId:z.string().uuid()}).parse(d)).handler(async({data,context})=>{
 const r=await context.supabase.rpc('reconcile_platform_access',{_target:data.userId});
 if(r.error)throw new Error(r.error.message);
 return {cleared:r.data??0};
});
export const listPlatformAdmins=createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const [admins,invites,audit]=await Promise.all([
  context.supabase.rpc('list_platform_admins'),
  context.supabase.rpc('list_platform_access_invites'),
  context.supabase.from('platform_admin_audit').select('action,at,target_email,actor').order('at',{ascending:false}).limit(50),
 ]);
 if(admins.error||invites.error||audit.error)throw new Error('Super admin access required');
 const ids=(admins.data??[]).map(a=>a.user_id);
 const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');
 const profiles=ids.length ? await db.from('profiles').select('id,display_name').in('id',ids) : {data:[],error:null};
 if(profiles.error)throw new Error('Administrator names could not be loaded');
 return {
  admins:(admins.data??[]).map(a=>({...a,display_name:profiles.data?.find(p=>p.id===a.user_id)?.display_name??null})),
  invites:invites.data??[],audit:audit.data??[],me:context.userId,
 };
});
export const createPlatformInvite=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((d)=>z.object({email:z.string().email(),role:z.enum(['super_admin','partner'])}).parse(d)).handler(async({data,context})=>{
 const r=await context.supabase.rpc('create_platform_invite',{_email:data.email,_role:data.role,_days:7});
 if(r.error)throw new Error(r.error.message); return {token:r.data as string};
});
export const revokePlatformInvite=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((d)=>z.object({id:z.string().uuid()}).parse(d)).handler(async({data,context})=>{
 const r=await context.supabase.rpc('revoke_platform_invite',{_id:data.id}); if(r.error)throw new Error(r.error.message); return {saved:true};
});
export const acceptPlatformInvite=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((d)=>z.object({token:z.string().min(20).max(200)}).parse(d)).handler(async({data,context})=>{
 const r=await context.supabase.rpc('accept_platform_invite',{_token:data.token}); if(r.error)throw new Error(r.error.message); return {role:r.data as string};
});

export const getRenquestConnector = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  const {data:isSuper}=await context.supabase.rpc('is_super_admin');
  if(!isSuper) throw new Error('Super admin access required');
  const configured={RENQUEST_KEY_ID:!!process.env['RENQUEST_KEY_ID'],RENQUEST_KEY_SECRET:!!process.env['RENQUEST_KEY_SECRET'],RENQUEST_HUB:/^https:\/\//.test(process.env['RENQUEST_HUB']??'')};
  const [conn,reqs]=await Promise.all([
    context.supabase.from('renquest_connection').select('key_id,handshake_ok_at,capabilities,last_grant_at,last_error'),
    context.supabase.from('renquest_access_requests').select('request_id,action,email,role,tenant,created_at').order('created_at',{ascending:false}).limit(20),
  ]);
  return {configured,connections:conn.data??[],requests:reqs.data??[]};
});
