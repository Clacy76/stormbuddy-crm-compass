import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { getRenquestConnector } from '@/lib/platform-admin.functions';
import { Badge } from '@/components/ui/badge';

export function RenquestConnectorPanel(){
  const fn=useServerFn(getRenquestConnector);
  const {data,error}=useQuery({queryKey:['renquest-connector'],queryFn:()=>fn()});
  if(error) return null;
  if(!data) return <p className="text-sm text-muted-foreground">Loading Command Center connection…</p>;
  const allSet=Object.values(data.configured).every(Boolean);
  const c=data.connections[0];
  return <section className="space-y-2 rounded-lg border border-border p-4">
    <h2 className="text-lg font-bold">Renquest Command Center connection</h2>
    <div className="flex flex-wrap gap-2 text-sm">{Object.entries(data.configured).map(([k,v])=><Badge key={k} variant={v?'secondary':'outline'}>{k}: {v?'set':'missing'}</Badge>)}</div>
    <p className="text-sm">{!allSet?'Not configured — add the three secrets in project settings, then run the handshake from the Command Center.':c?.handshake_ok_at?`Connection verified ${new Date(c.handshake_ok_at).toLocaleString()} · Admin ready · SSO not supported`:'Secrets set · waiting for handshake. Remote changes are refused until it passes.'}</p>
    {c?.last_error&&<p className="text-sm text-destructive">Last error: {c.last_error}</p>}
    <p className="text-xs text-muted-foreground">Remote roles: tenant "all" → admin = super admin (never owner), viewer = read-only partner. Company tenant → admin = company admin, manager = sales manager. Owner, company owners and the last super admin cannot be changed remotely. Secret values are never shown here.</p>
    {data.requests.length>0&&<div className="text-sm">{data.requests.map(r=><div key={r.request_id} className="border-b border-border py-1">{r.action} · {r.email} · {r.role} · {r.tenant} · {new Date(r.created_at).toLocaleString()}</div>)}</div>}
  </section>;
}
