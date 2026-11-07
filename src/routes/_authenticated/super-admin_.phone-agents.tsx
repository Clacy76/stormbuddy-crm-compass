import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Phone, ShieldCheck, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { getPhoneInventory, saveAgent, setAgentStatus, searchNumbers, purchaseNumber, reassignNumber, releaseNumber, configureWebhook } from "@/lib/phone-admin.functions";
import { PRODUCT_LABEL, OUTBOUND_AGENT_TERMS, OUTBOUND_AGENT_NAME, usageForProduct, PHONE_AGENT_TERMS, PHONE_LIMITS, buyPhrase, releasePhrase, money, phoneEstimate } from "@/lib/phone-agents";

export const Route = createFileRoute("/_authenticated/super-admin_/phone-agents")({
  head: () => ({ meta: [
    { title: "AI Phone Agents — StormBuddy Super Admin" },
    { name: "description", content: "Provision AI phone agents and Twilio numbers for StormBuddy companies." },
    { property: "og:title", content: "AI Phone Agents — StormBuddy" },
    { property: "og:description", content: "Super-admin phone agent and number provisioning." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: PhoneAgents,
});

const blank = { id: undefined as string | undefined, kind: "inbound" as "inbound" | "outbound", companyId: "", name: "", voice: "Google.en-US-Chirp3-HD-Aoede", greeting: "", businessName: "", hours: "Mon–Fri 8am–6pm", timezone: "America/Chicago", forwardingNumber: "", monthlyMinuteCap: 300, allowOverage: false };
const sel = "h-9 rounded-md border border-input bg-background px-2 text-sm";

function PhoneAgents() {
  const qc = useQueryClient();
  const inv = useQuery({ queryKey: ["phone-inventory"], queryFn: () => getPhoneInventory(), retry: false });
  const [form, setForm] = useState(blank);
  const [search, setSearch] = useState({ type: "local" as "local" | "toll_free", areaCode: "" });
  const [results, setResults] = useState<any[]>([]);
  const [note, setNote] = useState("");
  const [buy, setBuy] = useState<{ phone: string; agentId: string; primary: boolean; confirm: string; cost: string } | null>(null);
  const [rel, setRel] = useState<{ id: string; phone: string; confirm: string } | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["phone-inventory"] });

  const d = inv.data;
  const coName = useMemo(() => new Map<string, string>((d?.companies ?? []).map((c: any) => [c.id, c.name])), [d]);
  const agentName = useMemo(() => new Map<string, string>((d?.agents ?? []).map((a: any): [string, string] => [a.id, `${PRODUCT_LABEL[a.kind as "inbound"]} (${a.name}) · ${coName.get(a.company_id) ?? "?"}`])), [d, coName]);

  if (inv.isPending) return <p className="p-6 text-sm text-muted-foreground">Checking access…</p>;
  if (inv.error || !d) return <div className="mx-auto max-w-lg p-8"><ShieldCheck className="mb-4 h-10 w-10 text-muted-foreground" /><h1 className="text-2xl font-bold">Super admin required</h1><p className="my-4 text-muted-foreground">Phone agent provisioning is limited to StormBuddy super admins.</p><Button asChild variant="outline"><Link to="/dashboard">Back to CRM</Link></Button></div>;

  const live = d.numbers.filter((n: any) => n.status !== "released");
  const cycle = new Date(); const cycleKey = new Date(Date.UTC(cycle.getUTCFullYear(), cycle.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const secsBy = (co: string, kind: "inbound" | "outbound") => usageForProduct(d.usage.filter((u: any) => u.company_id === co && String(u.cycle_start).slice(0, 10) === cycleKey), kind);

  const run = async (p: Promise<any>, ok: string) => { try { const r = await p; if (r?.error) { toast.error(r.error); return false; } toast.success(ok); refresh(); return true; } catch (e) { toast.error((e as Error).message); return false; } };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-3"><Phone className="h-7 w-7 text-primary" /><div><h1 className="text-xl font-bold">AI phone agents</h1><p className="text-sm text-muted-foreground">{d.agents.length} agents · {live.length} numbers · super admin only</p></div></div>
        <Button asChild variant="outline"><Link to="/super-admin"><ArrowLeft />Super Admin</Link></Button>
      </div></header>
      <main className="mx-auto max-w-7xl space-y-5 px-5 py-5">
        <section className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-3 text-sm">
          <p>Twilio connection: <Badge variant={d.twilioLinked ? "default" : "destructive"}>{d.twilioLinked ? "Linked" : "Not linked"}</Badge></p>
          <p>Call signature check: <Badge variant={d.authTokenSet ? "default" : "destructive"}>{d.authTokenSet ? "Ready" : "Auth token missing — calls refused"}</Badge></p>
          <p>Webhooks point to: <span className="font-mono text-xs">{d.webhookBase}</span></p>
          <p className="sm:col-span-3 text-xs text-muted-foreground">Two separate products, both draft and not billed. <b>Inbound Receptionist</b>: {money(PHONE_AGENT_TERMS.monthlyCentsPerAgent)}/mo incl. 1 local number + {PHONE_AGENT_TERMS.includedInboundMinutesPerAgent} inbound minutes, {money(PHONE_AGENT_TERMS.overageCentsPerMinute)}/min overage, {money(PHONE_AGENT_TERMS.extraNumberCentsPerMonth)}/mo extra number; company picks the name. <b>Jackie Outbound</b> (First on the Door Voice): {money(OUTBOUND_AGENT_TERMS.monthlyCents)}/mo plus usage, always named Jackie, own number and caller ID; calling is off.</p>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="space-y-3 rounded-lg border border-border bg-card p-4">
            <h2 className="font-semibold">{form.id ? `Edit ${PRODUCT_LABEL[form.kind]}` : "Create agent"}</h2>
            <div className="flex gap-2">{(["inbound", "outbound"] as const).map((k) => <Button key={k} size="sm" variant={form.kind === k ? "default" : "outline"} disabled={!!form.id} onClick={() => setForm({ ...form, kind: k, name: k === "outbound" ? OUTBOUND_AGENT_NAME : "" })}>{PRODUCT_LABEL[k]}</Button>)}</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Company</Label><select className={sel + " w-full"} value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}><option value="">Choose…</option>{d.companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
              <div><Label>Agent name</Label><Input value={form.kind === "outbound" ? OUTBOUND_AGENT_NAME : form.name} disabled={form.kind === "outbound"} placeholder="e.g. Sarah" onChange={(e) => setForm({ ...form, name: e.target.value })} />{form.kind === "outbound" && <p className="text-xs text-muted-foreground">Jackie Outbound is always named Jackie. The inbound receptionist keeps its own name.</p>}</div>
              <div><Label>Business name spoken</Label><Input value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} /></div>
              <div><Label>Voice (saved; built-in voice used for now)</Label><Input value={form.voice} onChange={(e) => setForm({ ...form, voice: e.target.value })} /></div>
              <div><Label>Hours</Label><Input value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} /></div>
              <div><Label>Time zone</Label><Input value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} /></div>
              <div><Label>Forward to (+1…)</Label><Input placeholder="+12145550100" value={form.forwardingNumber} onChange={(e) => setForm({ ...form, forwardingNumber: e.target.value })} /></div>
              <div><Label>Monthly minute limit</Label><Input type="number" value={form.monthlyMinuteCap} onChange={(e) => setForm({ ...form, monthlyMinuteCap: Number(e.target.value) })} /></div>
            </div>
            <div><Label>Custom greeting (optional — recording notice is always added)</Label><Textarea rows={2} value={form.greeting} onChange={(e) => setForm({ ...form, greeting: e.target.value })} /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.allowOverage} onChange={(e) => setForm({ ...form, allowOverage: e.target.checked })} />Keep answering past the limit (overage). Off = pause at limit.</label>
            <div className="flex gap-2">
              <Button disabled={!form.companyId || (form.kind === "inbound" && !form.name.trim())} onClick={async () => { if (await run(saveAgent({ data: { ...form, greeting: form.greeting || null, forwardingNumber: form.forwardingNumber || null } }), "Agent saved")) setForm(blank); }}>Save agent</Button>
              {form.id && <Button variant="outline" onClick={() => setForm(blank)}>Cancel</Button>}
            </div>
          </section>

          <section className="space-y-3 rounded-lg border border-border bg-card p-4">
            <h2 className="font-semibold">Find a number</h2>
            <div className="flex flex-wrap gap-2">
              <select className={sel} value={search.type} onChange={(e) => setSearch({ ...search, type: e.target.value as any })}><option value="local">Local</option><option value="toll_free">Toll-free</option></select>
              <Input className="h-9 w-28" placeholder="Area code" maxLength={3} value={search.areaCode} onChange={(e) => setSearch({ ...search, areaCode: e.target.value.replace(/\D/g, "") })} />
              <Button size="sm" onClick={async () => { const r: any = await searchNumbers({ data: { type: search.type, areaCode: search.areaCode || undefined } }); if (r.error) toast.error(r.error); setResults(r.numbers); setNote(r.priceNote ?? ""); }}><Search />Search</Button>
            </div>
            {note && <p className="text-xs text-muted-foreground">{note}</p>}
            <ul className="divide-y divide-border text-sm">{results.map((n) => (
              <li key={n.phone} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b>{n.friendly}</b> · {n.locality ?? ""} {n.region ?? ""} · {Object.entries(n.capabilities).filter(([, v]) => v).map(([k]) => k).join("/")}</span>
                <Button size="sm" variant="outline" onClick={() => setBuy({ phone: n.phone, agentId: "", primary: true, confirm: "", cost: "" })}>Buy…</Button>
              </li>))}</ul>
            {buy && <div className="space-y-2 rounded-md border border-primary p-3 text-sm">
              <p className="font-medium">Buy {buy.phone}? This charges the Twilio account monthly.</p>
              <select className={sel + " w-full"} value={buy.agentId} onChange={(e) => setBuy({ ...buy, agentId: e.target.value })}><option value="">Assign to agent…</option>{d.agents.map((a: any) => <option key={a.id} value={a.id}>{agentName.get(a.id)}</option>)}</select>
              <label className="flex items-center gap-2"><input type="checkbox" checked={buy.primary} onChange={(e) => setBuy({ ...buy, primary: e.target.checked })} />Primary number</label>
              <Input placeholder="Twilio monthly cost you confirmed, e.g. 1.15" value={buy.cost} onChange={(e) => setBuy({ ...buy, cost: e.target.value })} />
              <Input placeholder={`Type ${buyPhrase(buy.phone)}`} value={buy.confirm} onChange={(e) => setBuy({ ...buy, confirm: e.target.value })} />
              <p className="text-xs text-muted-foreground">Limits: {PHONE_LIMITS.maxNumbersPerAgent} per agent, {PHONE_LIMITS.maxPurchasesPerDay} purchases per day.</p>
              <div className="flex gap-2"><Button disabled={!buy.agentId || buy.confirm !== buyPhrase(buy.phone)} onClick={async () => { const cost = buy.cost ? Math.round(Number(buy.cost) * 100) : null; if (await run(purchaseNumber({ data: { phone: buy.phone, type: search.type, agentId: buy.agentId, primary: buy.primary, confirm: buy.confirm, monthlyCostCents: Number.isFinite(cost) ? cost : null } }), "Number bought and connected")) { setBuy(null); setResults([]); } }}>Confirm purchase</Button><Button variant="outline" onClick={() => setBuy(null)}>Cancel</Button></div>
            </div>}
          </section>
        </div>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="mb-3 font-semibold">Agents — Inbound Receptionist and Jackie Outbound are listed and billed separately</h2>
          {!d.agents.length ? <p className="text-sm text-muted-foreground">No agents yet.</p> :
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-muted-foreground"><tr><th className="p-2">Product</th><th>Agent</th><th>Company</th><th>Status</th><th>Numbers</th><th>Minutes this month</th><th>Draft estimate</th><th></th></tr></thead><tbody>
            {d.agents.map((a: any) => { const nums = live.filter((n: any) => n.agent_id === a.id); const secs = secsBy(a.company_id, a.kind); const est = a.kind === "inbound" ? phoneEstimate([{ numbers: nums.length, connectedSeconds: secs }]).totalCents : OUTBOUND_AGENT_TERMS.monthlyCents; const pct = a.monthly_minute_cap ? Math.round(secs / 60 / a.monthly_minute_cap * 100) : 0; return (
              <tr key={a.id} className="border-t border-border"><td className="p-2"><Badge variant={a.kind === "outbound" ? "destructive" : "default"}>{PRODUCT_LABEL[a.kind as "inbound"]}</Badge></td><td className="font-medium">{a.name}</td><td>{coName.get(a.company_id)}</td>
                <td><Badge variant={a.status === "active" ? "default" : "secondary"}>{a.status}</Badge></td>
                <td>{nums.map((n: any) => <div key={n.id}>{n.phone_number}{n.is_primary ? " (primary)" : ""}</div>)}</td>
                <td>{Math.ceil(secs / 60)} / {a.monthly_minute_cap}{pct >= 80 && <Badge variant="destructive" className="ml-1">{pct}%</Badge>}</td>
                <td>{money(est)}{a.kind === "outbound" ? " + usage" : ""}</td>
                <td className="space-x-1 whitespace-nowrap">
                  <Button size="sm" variant="outline" onClick={() => setForm({ id: a.id, kind: a.kind, companyId: a.company_id, name: a.name, voice: a.voice, greeting: a.greeting ?? "", businessName: a.business_name, hours: a.hours?.text ?? "", timezone: a.timezone, forwardingNumber: a.forwarding_number ?? "", monthlyMinuteCap: a.monthly_minute_cap, allowOverage: a.allow_overage })}>Edit</Button>
                  {a.status === "active" ? <Button size="sm" variant="outline" onClick={() => confirm(`Pause ${a.name}? Calls will hear "not available".`) && run(setAgentStatus({ data: { id: a.id, status: "paused" } }), "Paused")}>Pause</Button>
                    : <Button size="sm" onClick={() => confirm(`Activate ${a.name}? Real callers will reach this agent.`) && run(setAgentStatus({ data: { id: a.id, status: "active" } }), "Active")}>Activate</Button>}
                </td></tr>); })}
          </tbody></table></div>}
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="mb-3 font-semibold">Number inventory</h2>
          {!d.numbers.length ? <p className="text-sm text-muted-foreground">No numbers bought here yet.</p> :
          <ul className="divide-y divide-border text-sm">{d.numbers.map((n: any) => (
            <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><b>{n.phone_number}</b> · {n.purpose ? PRODUCT_LABEL[n.purpose as "inbound"] : "no product"} · {n.number_type} · {n.status} · {n.agent_id ? agentName.get(n.agent_id) : coName.get(n.company_id) ?? "unassigned"} · {n.monthly_cost_cents != null ? `${money(n.monthly_cost_cents)}/mo` : "cost not recorded"}</span>
              {n.status !== "released" && <span className="flex flex-wrap gap-1">
                <select className={sel} defaultValue="" onChange={(e) => { const v = e.target.value; e.target.value = ""; if (v && confirm("Reassign this number? Callers will reach the new agent.")) run(reassignNumber({ data: { numberId: n.id, agentId: v === "none" ? null : v, primary: !live.some((x: any) => x.agent_id === v && x.is_primary) } }), "Reassigned"); }}>
                  <option value="">Reassign…</option><option value="none">Unassign</option>{d.agents.filter((a: any) => a.id !== n.agent_id && (!n.purpose || a.kind === n.purpose)).map((a: any) => <option key={a.id} value={a.id}>{agentName.get(a.id)}</option>)}</select>
                {n.purpose === "inbound" && <Button size="sm" variant="outline" onClick={() => run(configureWebhook({ data: { numberId: n.id } }), "Webhooks set")}>Set webhooks</Button>}
                <Button size="sm" variant="destructive" onClick={() => setRel({ id: n.id, phone: n.phone_number, confirm: "" })}>Release…</Button>
              </span>}
            </li>))}</ul>}
          {rel && <div className="mt-3 space-y-2 rounded-md border border-destructive p-3 text-sm"><p>Releasing returns {rel.phone} to Twilio. It may be impossible to get back.</p>
            <Input placeholder={`Type ${releasePhrase(rel.phone)}`} value={rel.confirm} onChange={(e) => setRel({ ...rel, confirm: e.target.value })} />
            <div className="flex gap-2"><Button variant="destructive" disabled={rel.confirm !== releasePhrase(rel.phone)} onClick={async () => { if (await run(releaseNumber({ data: { numberId: rel.id, confirm: rel.confirm } }), "Released")) setRel(null); }}>Release</Button><Button variant="outline" onClick={() => setRel(null)}>Cancel</Button></div></div>}
          <p className="mt-3 text-xs text-muted-foreground">Inbound test: activate the Inbound Receptionist, then call its main number from your own phone. Calls are answered only after Twilio's signature is verified.</p>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-lg border border-border bg-card p-4"><h2 className="mb-3 font-semibold">Recent calls</h2>
            {!d.calls.length ? <p className="text-sm text-muted-foreground">No calls yet.</p> : <ul className="divide-y divide-border text-sm">{d.calls.map((c: any) => <li key={c.id} className="py-2"><b>{c.from_number ?? "Unknown"}</b> · {coName.get(c.company_id)} · {c.status} · {Math.ceil((c.duration_seconds ?? 0) / 60)} min · {new Date(c.created_at).toLocaleString()}<p className="text-xs text-muted-foreground">{c.summary}</p></li>)}</ul>}</section>
          <section className="rounded-lg border border-border bg-card p-4"><h2 className="mb-3 font-semibold">Audit trail</h2>
            {!d.audit.length ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : <ul className="divide-y divide-border text-xs">{d.audit.map((a: any) => <li key={a.id} className="py-1.5"><b>{a.action}</b> {a.phone_number ?? ""} {a.company_id ? `· ${coName.get(a.company_id) ?? ""}` : ""} · {new Date(a.at).toLocaleString()}</li>)}</ul>}</section>
        </div>
      </main>
    </div>
  );
}
