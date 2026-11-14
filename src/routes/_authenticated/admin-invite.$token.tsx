import { createFileRoute, Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useState } from 'react';
import { acceptPlatformInvite } from '@/lib/platform-admin.functions';
import { Button } from '@/components/ui/button';
import { InvitedPasswordSetup } from '@/components/app/InvitedPasswordSetup';

export const Route=createFileRoute('/_authenticated/admin-invite/$token')({
 head:()=>({meta:[{title:'Accept Administrator Invite — StormBuddy'},{name:'description',content:'Accept a StormBuddy platform administrator invitation.'},{property:'og:title',content:'Administrator Invite — StormBuddy'},{property:'og:description',content:'Accept a platform administrator invitation.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),
 component:Accept,
});
function Accept(){
 const {token}=Route.useParams(); const accept=useServerFn(acceptPlatformInvite);
 const [msg,setMsg]=useState(''); const [ok,setOk]=useState(false); const [busy,setBusy]=useState(false);
 const acceptInvite=async()=>{setBusy(true);setMsg('');try{const r=await accept({data:{token}});setOk(true);setMsg(`Accepted: ${r.role==='super_admin'?'Super admin':'Partner'} access granted.`);}catch(e){setMsg(e instanceof Error?e.message:'The invitation could not be accepted.');}finally{setBusy(false);}};
 return <div className="mx-auto max-w-md space-y-4 p-8"><h1 className="text-2xl font-bold">Administrator invite</h1>
  <p className="text-sm text-muted-foreground">This invite only works for the exact email it was issued to, after that email is verified. No supplier account is required.</p>
  {!ok&&<Button disabled={busy} onClick={()=>void acceptInvite()}>{busy?'Accepting…':'Accept invite'}</Button>}
  {msg&&<p role={ok?'status':'alert'} className={ok?'text-sm':'text-sm text-destructive'}>{msg}</p>}
  {ok&&<><InvitedPasswordSetup/><Button asChild variant="outline" className="w-full"><Link to="/super-admin">Open Super Admin</Link></Button></>}
 </div>;
}
