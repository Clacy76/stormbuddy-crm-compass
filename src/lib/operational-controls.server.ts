import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { effectiveControls } from './operational-controls';
export async function assertOperational(client:SupabaseClient<Database>,companyId:string|null,kind:'stormy'|'ai'|'account') {
 const q=client.from('platform_controls').select('stormy_enabled,ai_enabled,account_enabled').in('scope',companyId?['global',companyId]:['global']);
 const {data,error}=await q;
 if(error)throw new Error('Unable to verify administrative controls');
 const flags=effectiveControls(data??[]);
 if(!flags.account_enabled)throw new Error('Account access is suspended by a platform administrator');
 if(kind!=='account'&&!flags.ai_enabled)throw new Error('AI is disabled by a platform administrator');
 if(kind==='stormy'&&!flags.stormy_enabled)throw new Error('Stormy is disabled by a platform administrator');
 return flags;
}