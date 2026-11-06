import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getHarborSyncState, prepareHarborSync } from '@/lib/harborshield-sync.functions';
export function HarborSyncPanel({ companyId, leadId, canEdit }: { companyId: string; leadId: string; canEdit: boolean }) {
  const load = useServerFn(getHarborSyncState); const prepare = useServerFn(prepareHarborSync);
  const [state, setState] = useState<Awaited<ReturnType<typeof getHarborSyncState>> | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; load({ data: { companyId, leadId } }).then(v => { if (live) setState(v); }).catch(() => {}); return () => { live = false; }; }, [companyId, leadId, load]);
  return <section className="space-y-3 border-t border-border py-4"><h3 className="font-semibold">HarborShield portal sharing</h3><p className="text-sm text-muted-foreground">Prepare this property's invitation, roadmap, document list and chat connection for HarborShield. Everything stays held in the CRM; nothing is sent.</p>
    {canEdit && <Button variant="outline" disabled={busy} onClick={async () => { setBusy(true); try { await prepare({ data: { companyId, leadId } }); setState(await load({ data: { companyId, leadId } })); toast.success('Sharing prepared and held; nothing sent'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not prepare sharing'); } finally { setBusy(false); } }}>Prepare portal sharing — no delivery</Button>}
    {state?.bindings.map(b => <p key={b.id} className="text-sm">HarborShield enrollment <Badge variant="secondary">{b.state}</Badge> · Outreach disabled</p>)}
    <ul className="space-y-1 text-xs">{state?.events.map(e => <li key={e.id}>{e.event_type} · {e.state} · {new Date(e.created_at).toLocaleString()}</li>)}</ul>
  </section>;
}