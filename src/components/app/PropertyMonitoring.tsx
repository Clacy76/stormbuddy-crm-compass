import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { CloudSun, RefreshCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { confirmMonitoringLocation, getPropertyMonitoring, registerMonitoring, setMonitoringConsent, syncMonitoringStorms } from '@/lib/monitoring.functions';

export function PropertyMonitoring({ companyId, leadId, homeowner = false, canEdit = false }: { companyId: string; leadId: string; homeowner?: boolean; canEdit?: boolean }) {
  const load = useServerFn(getPropertyMonitoring);
  const register = useServerFn(registerMonitoring);
  const consent = useServerFn(setMonitoringConsent);
  const confirm = useServerFn(confirmMonitoringLocation);
  const sync = useServerFn(syncMonitoringStorms);
  const [data, setData] = useState<Awaited<ReturnType<typeof getPropertyMonitoring>> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [choices, setChoices] = useState({ monitoring: false, email: false, sms: false, call: false });
  const [lat, setLat] = useState(''); const [lng, setLng] = useState('');
  const refresh = async () => {
    const result = await load({ data: { companyId, leadId } });
    setData(result); setError('');
    const c = result.consents[0];
    setChoices({ monitoring: c?.monitoring ?? false, email: c?.email ?? false, sms: c?.sms ?? false, call: c?.call ?? false });
    setLat(result.property?.latitude?.toString() ?? ''); setLng(result.property?.longitude?.toString() ?? '');
  };
  useEffect(() => { let alive = true; setData(null); load({ data: { companyId, leadId } }).then(result => {
    if (!alive) return; setData(result); const c = result.consents[0];
    setChoices({ monitoring: c?.monitoring ?? false, email: c?.email ?? false, sms: c?.sms ?? false, call: c?.call ?? false });
    setLat(result.property?.latitude?.toString() ?? ''); setLng(result.property?.longitude?.toString() ?? '');
  }).catch(() => { if (alive) setError('Monitoring could not be loaded.'); }); return () => { alive = false; }; }, [companyId, leadId, load]);
  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true); try { await action(); await refresh(); toast.success(message); } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
  };
  const p = data?.property;
  return <section className="space-y-3 border-t border-border py-4">
    <h3 className="flex flex-wrap items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4" />Property monitoring <Badge variant="secondary">{data?.consents.some(c => c.monitoring) ? p?.location_confirmed_at ? 'Ready for storm checks' : 'Location confirmation needed' : 'Not enrolled for monitoring'}</Badge></h3>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {!data && !error && <p className="text-sm text-muted-foreground">Loading…</p>}
    {data && !p && <><p className="text-sm text-muted-foreground">No monitoring property registered. Invitations and consent are separate.</p>{canEdit && <Button disabled={busy} variant="outline" onClick={() => run(() => register({ data: { companyId, leadId } }), 'Property registered; monitoring remains off')}>Register property</Button>}</>}
    {p && <>
      <p className="break-all text-xs text-muted-foreground">Property ID: {p.id} · {p.address}</p>
      {homeowner ? <>
        <p className="text-sm">Choose your permissions for this property and contractor. All choices are optional and can be withdrawn here. No calls, texts or emails are being sent during verification.</p>
        <div className="grid gap-3 sm:grid-cols-2">{([['monitoring', 'Monitor this property and show storm alerts to my roofer'], ['email', 'Request storm follow-up by email'], ['sms', 'Request storm follow-up by text message'], ['call', 'Request storm follow-up by phone']] as const).map(([key, label]) => <label key={key} className="flex items-start gap-2 text-sm"><Checkbox checked={choices[key]} onCheckedChange={checked => setChoices(v => ({ ...v, [key]: checked === true }))} />{label}</label>)}</div>
        <p className="text-xs text-muted-foreground">Disclosure monitoring-v1 · Consent is not a purchase requirement. Future automated outreach also requires a verified roofer add-on and confirmed contact details.</p>
        <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => run(() => consent({ data: { propertyId: p.id, ...choices } }), 'Permissions saved')}>Save permissions</Button><Button disabled={busy} variant="outline" onClick={() => run(() => consent({ data: { propertyId: p.id, monitoring: false, email: false, sms: false, call: false } }), 'Monitoring and outreach permissions withdrawn')}>Withdraw all permissions</Button></div>
        <details><summary className="cursor-pointer text-sm font-semibold">Confirm property location</summary><div className="mt-3 space-y-2"><p className="text-xs text-muted-foreground">Enter the coordinates for this roof, not a city center. A confirmed location is required before storm checks.</p><div className="flex flex-wrap gap-2"><Input className="w-40" aria-label="Property latitude" type="number" step="any" value={lat} onChange={e => setLat(e.target.value)} /><Input className="w-40" aria-label="Property longitude" type="number" step="any" value={lng} onChange={e => setLng(e.target.value)} /><Button disabled={busy || !lat || !lng} variant="outline" onClick={() => run(() => confirm({ data: { propertyId: p.id, lat: Number(lat), lng: Number(lng) } }), 'Property location confirmed')}>Confirm location</Button></div></div></details>
      </> : <p className="text-sm text-muted-foreground">Core includes storm tracking, canvassing, monitored property alerts to your roofing team and manual follow-up. First on the Door is a separate paid opt-in add-on. Automated outreach, storm-triggered booking and homeowner alerts require verified HarborShield enrollment and reviewed channel consent; delivery is disabled.</p>}
      <Button variant="outline" size="sm" disabled={busy || homeowner || !p.location_confirmed_at || !data.consents.some(c => c.monitoring)} onClick={() => run(() => sync({ data: { propertyId: p.id } }), 'Stored radar checked; no outreach sent')}><RefreshCw />Check stored storm data</Button>
      <p className="text-xs text-muted-foreground">NOAA MRMS rolling 24-hour radar estimates within ½ mile; not confirmed damage or a precise storm time. Checks run on request, not automatically.</p>
      <ul className="space-y-2">{data.events.map(event => <li key={event.id} className="border-b border-border py-2 text-sm"><CloudSun className="mr-2 inline h-4 w-4" />{event.hail_inches}″ radar-estimated hail · product time {new Date(event.observed_at).toLocaleString()} · {event.source}</li>)}</ul>
      {!data.events.length && <p className="text-xs text-muted-foreground">No saved property storm alerts.</p>}
    </>}
  </section>;
}