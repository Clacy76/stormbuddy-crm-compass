import {createServerFn} from '@tanstack/react-start';
import {requireSupabaseAuth} from '@/integrations/supabase/auth-middleware';
import {z} from 'zod';
export const mobileSetup=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async()=>({pushConfigured:process.env['NATIVE_PUSH_CONFIGURED']==='true',oauthConfigured:false}));
export const registerNativeDevice=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
 .inputValidator((d:unknown)=>z.object({companyId:z.string().uuid(),installationId:z.string().uuid(),platform:z.enum(['ios','android']),token:z.string().min(16).max(4096)}).parse(d))
 .handler(async({data,context})=>{
 if(process.env['NATIVE_PUSH_CONFIGURED']!=='true')throw new Error('APNs/FCM setup is required; notifications are not enabled.');
 const {assertOperational}=await import('./operational-controls.server');await assertOperational(context.supabase,data.companyId,'account');
 const {data:member,error:memberError}=await context.supabase.from('company_members').select('user_id').eq('company_id',data.companyId).eq('user_id',context.userId).maybeSingle();
 if(memberError||!member)throw new Error('Company access required');
 const {error}=await context.supabase.from('native_devices').upsert({company_id:data.companyId,user_id:context.userId,installation_id:data.installationId,platform:data.platform,token:data.token,updated_at:new Date().toISOString()},{onConflict:'user_id,installation_id'});
 if(error)throw new Error('Device registration could not be saved');return {registered:true};
 });
export const revokeNativeDevice=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((d:unknown)=>z.object({installationId:z.string().uuid()}).parse(d)).handler(async({data,context})=>{
 const {error}=await context.supabase.from('native_devices').delete().eq('user_id',context.userId).eq('installation_id',data.installationId);if(error)throw new Error('Device revocation could not be completed');return {revoked:true};
});
export const requestAccountDeletion=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((d:unknown)=>z.object({confirm:z.literal('DELETE')}).parse(d)).handler(async({context})=>{
 const {data:existing}=await context.supabase.from('account_deletion_requests').select('id,status').eq('user_id',context.userId).maybeSingle();if(existing)return existing;
 const {data,error}=await context.supabase.from('account_deletion_requests').insert({user_id:context.userId}).select('id,status').single();if(error)throw new Error('Deletion request could not be saved');return data;
});