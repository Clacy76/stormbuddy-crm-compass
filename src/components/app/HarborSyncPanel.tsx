import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getHarborSyncState, prepareHarborSync } from '@/lib/harborshield-sync.functions';
import { connectHarborChat, getHarborChatState } from '@/lib/harborshield-chat.functions';
export function HarborSyncPanel({ companyId, leadId, canEdit }: { companyId: string; leadId: string; canEdit: boolean }) {
  const load = useServerFn(getHarborSyncState); const prepare = useServerFn(prepareHarborSync);
  const [state, setState] = useState<Awaited<ReturnType<typeof getHarborSyncState>> | null>(null); const [busy, setBusy] = useState(false);
  const loadChat = useServerFn(getHarborChatState); const connectChat = useServerFn(connectHarborChat);
  const [chat, setChat] = useState<Awaited<ReturnType<typeof getHarborChatState>> | null>(null); const [chatBusy, setChatBusy] = useState(false); const [chatLink, setChatLink] = useState('');
  useEffect(() => { let live = true; loadChat({ data: { companyId, leadId } }).then(v => { if (live) setChat(v); }).catch(() => {}); return () => { live = false; }; }, [companyId, leadId, loadChat]);
  useEffect(() => { let live = true; load({ data: { companyId, leadId } }).then(v => { if (live) setState(v); }).catch(() => {}); return () => { live = false; }; }, [companyId, leadId, load]);
  return <section className="space-y-3 border-t border-border py-4"><h3 className="font-semibold">HarborShield portal sharing</h3><p className="text-sm text-muted-foreground">Prepare this property's invitation, roadmap, document list and chat connection for HarborShield. Everything stays held in the CRM; nothing is sent.</p>
    {canEdit && <Button variant="outline" disabled={busy} onClick={async () => { setBusy(true); try { await prepare({ data: { companyId, leadId } }); setState(await load({ data: { companyId, leadId } })); toast.success('Sharing prepared and held; nothing sent'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not prepare sharing'); } finally { setBusy(false); } }}>Prepare portal sharing — no delivery</Button>}
    {state?.bindings.map(b => <p key={b.id} className="text-sm">HarborShield enrollment <Badge variant="secondary">{b.state}</Badge> · Outreach disabled</p>)}
    <p className="text-sm text-muted-foreground">Core storm alerts to your roofing team and manual follow-up remain included. First on the Door automation is separate and currently disabled.</p>
    {state?.gates.map(gate => <details key={gate.bindingId}><summary className="cursor-pointer text-sm font-semibold">First on the Door safeguards · click to view</summary><ul className="mt-2 space-y-2 text-xs">{gate.checks.map(check => <li key={check.channel}><span className="font-semibold">{check.channel === 'portal' ? 'Homeowner alert' : check.channel === 'call' ? 'Jackie call / booking' : check.channel}</span>: {check.reasons.map(reason => ({ active_paid_live_addon_required: 'active paid add-on required', verified_harborshield_enrollment_required: 'verified HarborShield enrollment required', monitoring_consent_required: 'monitoring consent required', reviewed_channel_consent_required: 'reviewed channel consent required', quiet_hours_or_timezone_unverified: 'quiet hours or timezone not verified', budget_unavailable_or_exhausted: 'approved budget unavailable or exhausted', outbound_disabled_during_verification: 'delivery disabled' }[reason] ?? 'verification required')).join('; ')}</li>)}</ul></details>)}
    <div className="space-y-2 rounded-md border border-border p-3">
      <h4 className="text-sm font-semibold">Customer chat in the HarborShield 360 app <Badge variant="secondary">{!chat ? 'Checking…' : !chat.configured ? 'Not set up' : chat.state === 'active' ? 'Connected' : chat.state === 'invited' ? 'Waiting for homeowner' : chat.state === 'stopped' ? 'Ended' : 'Not connected'}</Badge></h4>
      <p className="text-xs text-muted-foreground">{chat && !chat.configured ? 'The connection to the separate HarborShield 360 app is not set up for this company, so Customer chat stays inside this CRM.' : "Connecting sends this homeowner's name and email to the HarborShield 360 app and creates their invitation link there. No email or text is sent; you share the link yourself. Only Customer chat text is exchanged, never internal rooms, notes, photos or files."}</p>
      {canEdit && chat?.configured && chat.state !== 'active' && <Button size="sm" variant="outline" disabled={chatBusy} onClick={async () => { setChatBusy(true); try { const r = await connectChat({ data: { companyId, leadId } }); setChatLink(r.inviteUrl ?? ''); setChat(await loadChat({ data: { companyId, leadId } })); toast.success(r.inviteUrl ? 'HarborShield 360 invitation link created; nothing was emailed' : 'Homeowner is already linked in HarborShield 360'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not connect customer chat'); } finally { setChatBusy(false); } }}>Connect customer chat to HarborShield 360</Button>}
      {chatLink && <p className="break-all rounded bg-muted p-2 text-xs">{chatLink}</p>}
    </div>
    <ul className="space-y-1 text-xs">{state?.events.map(e => <li key={e.id}>{e.event_type} · {e.state} · {new Date(e.created_at).toLocaleString()}</li>)}</ul>
  </section>;
}