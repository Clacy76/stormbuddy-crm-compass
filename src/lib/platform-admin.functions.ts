import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { canReadPlatform, canManagePlatform, summarizeStatuses } from './platform-admin';

export const getPlatformRole = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  const {data,error} = await context.supabase.from('platform_roles').select('role').eq('user_id',context.userId).maybeSingle();
  if(error) throw new Error('Unable to verify platform access');
  return canReadPlatform(data?.role) ? data?.role ?? null : null;
});

export const getPlatformOverview = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  const roleResult=await context.supabase.from('platform_roles').select('role').eq('user_id',context.userId).maybeSingle();
  if(roleResult.error || !canReadPlatform(roleResult.data?.role)) throw new Error('Platform administrator access required');
  const {supabaseAdmin: db}=await import('@/integrations/supabase/client.server');
  const since=new Date(Date.now()-30*86400000).toISOString();
  const [companies,users,members,records,events,billing,campaigns,qbo,requests,hail,roles,audit] = await Promise.all([
    db.from('companies').select('id,name,created_at').order('created_at',{ascending:false}),
    db.from('profiles').select('id',{count:'exact',head:true}),
    db.from('company_members').select('company_id',{count:'exact',head:true}),
    db.from('crm_records').select('rec_id',{count:'exact',head:true}),
    db.from('access_audit').select('action,at').gte('at',since).order('at',{ascending:false}).limit(1000),
    db.from('billing_entitlements').select('environment,status,product_area'),
    db.from('marketing_campaigns').select('status,actual_sent'),
    db.from('qbo_connections').select('status,last_success_at'),
    db.from('website_requests').select('id,company_id,kind,status,domain,created_at').order('created_at',{ascending:false}).limit(100),
    db.from('hail_ingest').select('day,status,cells,updated_at').order('updated_at',{ascending:false}).limit(1),
    roleResult.data?.role==='super_admin' ? db.from('platform_roles').select('user_id,role,granted_at') : Promise.resolve({data:[],error:null}),
    roleResult.data?.role==='super_admin' ? db.from('platform_admin_audit').select('action,at').order('at',{ascending:false}).limit(30) : Promise.resolve({data:[],error:null}),
  ]);
  for(const result of [companies,users,members,records,events,billing,campaigns,qbo,requests,hail,roles,audit]) if(result.error) throw new Error('Platform data could not be loaded');
  return {
    role:roleResult.data?.role, checkedAt:new Date().toISOString(),
    counts:{companies:companies.data?.length??0,users:users.count??0,memberships:members.count??0,records:records.count??0},
    companies:companies.data??[], activity:summarizeStatuses((events.data??[]).map(e=>({status:e.action}))), activityCapped:(events.data?.length??0)>=1000,
    subscriptions:{live:(billing.data??[]).filter(b=>b.environment==='live'&&b.product_area==='crm'),sandbox:(billing.data??[]).filter(b=>b.environment!=='live').length},
    campaigns:summarizeStatuses(campaigns.data??[]),sent:(campaigns.data??[]).reduce((n,c)=>n+c.actual_sent,0),
    accounting:summarizeStatuses(qbo.data??[]),lastAccountingSuccess:(qbo.data??[]).map(q=>q.last_success_at).filter((v):v is string=>Boolean(v)).sort().at(-1)??null,
    requests:roleResult.data?.role==='super_admin' ? requests.data??[] : [],requestStatuses:summarizeStatuses(requests.data??[]),hail:hail.data?.[0]??null,
    roles:roles.data??[],audit:audit.data??[],
    setup:{billingBridge:Boolean(process.env['BILLING_BRIDGE_SECRET']),quickBooks:Boolean(process.env['QBO_CLIENT_ID']&&process.env['QBO_CLIENT_SECRET']),bulkEmail:Boolean(process.env['MARKETING_EMAIL_API_KEY'])},
  };
});

export const managePlatformAccess = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input)=>z.object({email:z.string().email(),role:z.enum(['super_admin','partner','revoke'])}).parse(input)).handler(async ({data,context})=>{
  const role=await context.supabase.from('platform_roles').select('role').eq('user_id',context.userId).maybeSingle();
  if(role.error||!canManagePlatform(role.data?.role)) throw new Error('Super admin access required');
  const result=await context.supabase.rpc('manage_platform_access',{_email:data.email,_role:data.role});
  if(result.error) throw new Error(result.error.message);
  return {saved:true};
});