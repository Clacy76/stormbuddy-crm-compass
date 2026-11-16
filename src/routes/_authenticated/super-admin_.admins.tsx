import { createFileRoute, Link } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useState } from 'react';
import { ShieldCheck, ArrowLeft } from 'lucide-react';
import { listPlatformAdmins, managePlatformAccess, createPlatformInvite, revokePlatformInvite } from '@/lib/platform-admin.functions';
import { platformInviteLink } from '@/lib/platform-admin';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { RenquestConnectorPanel } from '@/components/app/RenquestConnectorPanel';

const opts=queryOptions({queryKey:['platform-admins'],queryFn:()=>listPlatformAdmins()});
export const Route=createFileRoute('/_authenticated/super-admin_/admins')({
 head:()=>({meta:[{title:'Administrator Access — StormBuddy'},{name:'description',content:'Grant, change and revoke StormBuddy platform administrators.'},{property:'og:title',content:'Administrator Access — StormBuddy'},{property:'og:description',content:'Protected platform administrator management.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),
 loader:({context})=>context.queryClient.ensureQueryData(opts),
 errorComponent:()=><div className="mx-auto max-w-lg p-8"><h1 className="text-2xl font-bold">Super admin access required</h1><p className="my-4 text-muted-foreground">Company owners and managers do not get platform administrator access.</p><Button asChild variant="outline"><Link to="/dashboard">Return to CRM</Link></Button></div>,
 component:Admins,
});
function Admins(){
 const {data}=useSuspenseQuery(opts); const qc=useQueryClient();
 const manage=useServerFn(managePlatformAccess), invite=useServerFn(createPlatformInvite), revokeInv=useServerFn(revokePlatformInvite);
 const [email,setEmail]=useState(''); const [role,setRole]=useState<'super_admin'|'partner'>('partner'); const [link,setLink]=useState('');
 const refresh=()=>qc.invalidateQueries({queryKey:['platform-admins']});
 const run=async(f:()=>Promise<unknown>,ok:string)=>{try{await f();toast.success(ok);refresh();}catch(e){toast.error(e instanceof Error?e.message:'Failed');}};
 const change=(e:string,r:'super_admin'|'partner'|'revoke')=>{ if((r==='revoke'||r==='partner')&&window.prompt(`Type ${e} to confirm ${r==='revoke'?'revoking all platform access':'changing to read-only partner'}`)!==e)return; run(()=>manage({data:{email:e,role:r}}),'Access updated'); };
 return <div className="mx-auto max-w-5xl space-y-8 p-5">
  <div className="flex items-center gap-3"><Button asChild variant="ghost" size="sm"><Link to="/super-admin"><ArrowLeft/>Super Admin</Link></Button><ShieldCheck className="text-primary"/><h1 className="text-2xl font-bold">Administrator Access</h1></div>
  <p className="text-sm text-muted-foreground">Platform roles only. Company permissions are managed separately in each company's Team settings. The owner and the last super admin cannot be removed; you cannot remove yourself.</p>
  <RenquestConnectorPanel/>
  <section className="space-y-2"><h2 className="text-lg font-bold">Current administrators</h2>
   {data.admins.map(a=><div key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 text-sm"><div><span className="font-medium">{a.display_name ? `${a.display_name} · ` : ''}{a.email}</span> <Badge variant="secondary">ASSIGNED · {a.role==='super_admin'?'Super admin':'Partner (read-only)'}</Badge>{a.is_owner&&<Badge className="ml-1">Owner</Badge>}{a.user_id===data.me&&<Badge variant="outline" className="ml-1">You</Badge>}</div>
    {!a.is_owner&&a.user_id!==data.me&&<div className="flex gap-2">{a.role==='partner'?<Button size="sm" variant="outline" onClick={()=>change(a.email,'super_admin')}>Make super admin</Button>:<Button size="sm" variant="outline" onClick={()=>change(a.email,'partner')}>Make partner</Button>}<Button size="sm" variant="destructive" onClick={()=>change(a.email,'revoke')}>Revoke</Button></div>}</div>)}
  </section>
  <section className="space-y-3"><h2 className="text-lg font-bold">Grant or invite</h2>
   <div className="flex flex-wrap gap-2"><Input className="max-w-xs" type="email" placeholder="email@company.com" value={email} onChange={e=>setEmail(e.target.value)}/>
    <select className="rounded-md border border-border bg-background px-2 text-sm" value={role} onChange={e=>setRole(e.target.value as 'super_admin'|'partner')}><option value="partner">Partner (read-only)</option><option value="super_admin">Super admin</option></select>
    <Button disabled={!email} onClick={()=>run(()=>manage({data:{email,role}}),'Granted to verified login')}>Grant existing login</Button>
    <Button variant="outline" disabled={!email} onClick={()=>run(async()=>{const r=await invite({data:{email,role}});setLink(`${window.location.origin}/admin-invite/${r.token}`);},'Invite link created')}>Create invite link</Button></div>
   {link&&<div className="space-y-1 rounded-md border border-border p-3 text-sm"><p>Shown once. Works only for {email} after they sign in with a verified email; expires in 7 days. No email is sent.</p><code className="block break-all">{link}</code><Button size="sm" onClick={()=>navigator.clipboard.writeText(link)}>Copy link</Button></div>}
  </section>
  <section className="space-y-2"><h2 className="text-lg font-bold">Invites</h2>{data.invites.length===0&&<p className="text-sm text-muted-foreground">None</p>}
   {data.invites.map(i=>{const st=i.accepted_at?'accepted':i.revoked_at?'revoked':new Date(i.expires_at)<new Date()?'expired':'pending';return <div key={i.id} className="flex items-center justify-between border-b border-border py-2 text-sm"><span>{i.email} · {i.role} · <Badge variant="outline">{st}</Badge></span>{st==='pending'&&<Button size="sm" variant="outline" onClick={()=>window.confirm(`Revoke invite for ${i.email}?`)&&run(()=>revokeInv({data:{id:i.id}}),'Invite revoked')}>Revoke</Button>}</div>;})}
  </section>
  <section className="space-y-1"><h2 className="text-lg font-bold">Audit log</h2>{data.audit.map((a,n)=><p key={n} className="text-xs text-muted-foreground">{new Date(a.at).toLocaleString()} · {a.action} · {a.target_email??'—'}</p>)}</section>
 </div>;
}
