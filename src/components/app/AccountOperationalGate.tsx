import type { ReactNode } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { useCompany } from '@/lib/company';
import { getAccountControls } from '@/lib/platform-admin.functions';
import { Button } from '@/components/ui/button';
export function AccountOperationalGate({children}:{children:ReactNode}){
 const company=useCompany();const qc=useQueryClient();
 const {data,error}=useQuery({queryKey:['account-controls',company.active.companyId],queryFn:()=>getAccountControls({data:{companyId:company.active.companyId}}),refetchInterval:15000});
 useEffect(()=>{if(data&&!data.account_enabled){void qc.cancelQueries({predicate:q=>q.queryKey[0]!=='account-controls'});qc.removeQueries({predicate:q=>q.queryKey[0]!=='account-controls'&&q.queryKey[0]!=='platform-role'});}},[data?.account_enabled,qc]);
 if(!data&&!error)return <p className="p-6">Checking account access…</p>;
 if(error||!data?.account_enabled)return <div className="space-y-4 p-8"><h1 className="text-2xl font-bold">Account access suspended</h1><p>Contact your StormBuddy administrator. Your records have not been deleted.</p><Button asChild variant="outline"><Link to="/super-admin">Administrator recovery</Link></Button></div>;
 return children;
}