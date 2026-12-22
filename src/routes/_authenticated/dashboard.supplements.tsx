import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Bot, FileText, Mail, Plus, Printer, Search, ShieldCheck, Upload, Users, Check, X, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { useCrm } from "@/components/app/CrmContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { runMacyOnSupplement, type MacyReport } from "@/lib/macy.functions";
import { approvedItems, canPrint, MACY_PRICE_CENTS, SUPPLEMENT_STATUSES, supplementTotal, type ItemDecision } from "@/lib/macy-rules";
import type { Tables } from "@/integrations/supabase/types";
import { SupplementCheckout } from "@/components/app/SupplementCheckout";
import { SupplementEvidence } from "@/components/app/SupplementEvidence";

type Sup = Tables<"supplements">;

export const Route = createFileRoute("/_authenticated/dashboard/supplements")({
  validateSearch: (s: Record<string, unknown>): { job?: string; id?: string; start?: string } => ({
    ...(typeof s["start"] === "string" && s["start"] ? { start: s["start"] } : {}),
    ...(typeof s["job"] === "string" && s["job"] ? { job: s["job"] } : {}),
    ...(typeof s["id"] === "string" && s["id"] ? { id: s["id"] } : {}),
  }),
  head: () => ({ meta: [
    { title: "Stormy Supplements — StormBuddy" },
    { name: "description", content: "Prepare, review and track insurance supplements with Macy, StormBuddy's AI supplement writer." },
    { property: "og:title", content: "Supplements with Macy AI — StormBuddy" },
    { property: "og:description", content: "Macy reads the carrier estimate and photos and drafts an itemized supplement for your review." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Supplements,
});

const usd = (n: number | null | undefined) => n == null ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD" });

async function shrink(file: File): Promise<{ name: string; dataUrl: string }> {
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const s = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
  return { name: file.name, dataUrl: c.toDataURL("image/jpeg", 0.8) };
}

function Supplements() {
  const { job, id, start: startFor } = Route.useSearch();
  const nav = Route.useNavigate();
  const { active } = useCompany();
  const { jobs, leads, loaded } = useCrm();
  const qc = useQueryClient();
  const listQ = useQuery({ queryKey: ["supplements", active.companyId], queryFn: async () => {
    const { data, error } = await supabase.from("supplements").select("*").eq("company_id", active.companyId).order("created_at", { ascending: false });
    if (error) throw error; return data;
  } });
  const [tab, setTab] = useState<"macy" | "writers">("macy");

  const start = async (jobId?: string) => {
    const j = jobs.find((x) => x.id === jobId); const l = leads.find((x) => x.id === jobId);
    const row = { company_id: active.companyId, job_rec_id: jobId ?? null, customer: j?.customer ?? l?.name ?? "", address: j?.address ?? l?.address ?? "", history: [{ at: new Date().toISOString(), event: "Supplement started" }] };
    const { data, error } = await supabase.from("supplements").insert(row).select("id").single();
    if (error) { toast.error("Couldn't start the supplement", { description: error.message }); return; }
    await qc.invalidateQueries({ queryKey: ["supplements"] });
    void nav({ search: { id: data.id } });
  };

  const startedFor = useRef<string | null>(null);
  // Opening from a job: reuse that job's open supplement or start one.
  useEffect(() => {
    if (!job || !listQ.data || !loaded) return;
    const existing = listQ.data.find((s) => s.job_rec_id === job && s.status !== "Closed");
    if (existing) void nav({ search: { id: existing.id }, replace: true });
    else if (startedFor.current !== job) { startedFor.current = job; void start(job); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job, listQ.data, loaded]);

  const current = listQ.data?.find((s) => s.id === id);
  // Sent here by Stormy when the job has no open supplement: the draft starts only when the person presses the button.
  const pending = startFor ? (() => { const j = jobs.find((x) => x.id === startFor); const l = leads.find((x) => x.id === startFor); return j ? { id: j.id, who: j.customer, where: j.address } : l ? { id: l.id, who: l.name, where: l.address } : null; })() : null;
  const pendingOpen = pending ? listQ.data?.find((s) => s.job_rec_id === pending.id && s.status !== "Closed") : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl font-extrabold">Supplements</h2>
          <p className="mt-1 max-w-2xl text-muted-foreground">Stormy guides your supplement, powered by Macy specialist analysis: it reads the carrier estimate and your photos and drafts the supplement. You approve every line before anything goes out.</p>
        </div>
        <div className="flex gap-1">
          <Button variant={tab === "macy" ? "default" : "outline"} onClick={() => setTab("macy")}><Bot />Macy AI Supplements</Button>
          <Button variant={tab === "writers" ? "default" : "outline"} onClick={() => setTab("writers")}><Users />Find a Supplement Writer</Button>
        </div>
      </div>

      {tab === "writers" ? <WritersPanel /> : current ? <Editor sup={current} onBack={() => void nav({ search: {} })} /> : (
        <>
          {pending && <Card><CardContent className="flex flex-wrap items-center gap-3 p-4">
            <div className="mr-auto min-w-0"><p className="font-bold">{pendingOpen ? "This job already has an open supplement" : "No open supplement for this job yet"}</p><p className="text-xs text-muted-foreground">{pending.who} · {pending.where}. {pendingOpen ? "Reopen it instead of starting another." : "Nothing is created or analyzed until you start the draft."}</p></div>
            {pendingOpen ? <Button onClick={() => void nav({ search: { id: pendingOpen.id } })}>Open {pendingOpen.order_no}</Button> : <Button onClick={() => void start(pending.id)}><Plus />Start supplement draft</Button>}
          </CardContent></Card>}
          <Card><CardContent className="flex flex-wrap items-center gap-3 p-4">
            <div className="mr-auto"><p className="font-bold">Macy AI Supplements · {usd(MACY_PRICE_CENTS / 100)} per supplement</p><p className="text-xs text-muted-foreground">Checkout isn't switched on yet, so nothing is charged.</p></div>
            <select aria-label="Pick a job" className="h-9 rounded-md border border-input bg-background px-2 text-sm" defaultValue="" onChange={(e) => e.target.value && void start(e.target.value)}>
              <option value="">Start from a job…</option>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.id} · {j.customer} · {j.address}</option>)}
            </select>
            <Button variant="outline" onClick={() => void start()}><Plus />Blank supplement</Button>
          </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Supplement dashboard</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              {listQ.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !listQ.data?.length ? <p className="text-sm text-muted-foreground">No supplements yet. Start one from a job above.</p> : (
                <table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground"><th className="p-2">Order</th><th className="p-2">Customer / address</th><th className="p-2">Carrier</th><th className="p-2">Status</th><th className="p-2 text-right">Carrier est.</th><th className="p-2 text-right">Requested</th><th className="p-2 text-right">Approved</th><th className="p-2">Updated</th></tr></thead>
                  <tbody>{listQ.data.map((s) => <tr key={s.id} className="cursor-pointer border-t border-border hover:bg-muted" onClick={() => void nav({ search: { id: s.id } })}>
                    <td className="p-2 font-mono text-xs">{s.order_no}{s.job_rec_id ? <div className="text-muted-foreground">{s.job_rec_id}</div> : null}</td>
                    <td className="p-2"><strong>{s.customer || "—"}</strong><div className="text-xs text-muted-foreground">{s.address}</div></td>
                    <td className="p-2">{s.carrier || "—"}</td><td className="p-2"><Badge variant="secondary">{s.status}</Badge></td>
                    <td className="p-2 text-right">{usd(s.carrier_amount)}</td><td className="p-2 text-right">{usd(s.requested_amount)}</td><td className="p-2 text-right">{usd(s.approved_amount)}</td>
                    <td className="p-2 text-xs text-muted-foreground">{new Date(s.updated_at).toLocaleDateString()}</td></tr>)}</tbody></table>
              )}
            </CardContent></Card>
        </>
      )}
    </div>
  );
}

function Editor({ sup, onBack }: { sup: Sup; onBack: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ customer: sup.customer, address: sup.address, carrier: sup.carrier, claim_number: sup.claim_number, loss_date: sup.loss_date ?? "", adjuster_email: sup.adjuster_email, carrier_estimate_text: sup.carrier_estimate_text, notes: sup.notes });
  const [extra, setExtra] = useState({ city: "", county: "", state: "", workScope: "Residential reroof", priceSheet: "", measurements: "" });
  const [photos, setPhotos] = useState<{ name: string; dataUrl: string }[]>([]);
  const [running, setRunning] = useState(false);
  const report = sup.report as MacyReport | null;
  const decisions = (sup.item_decisions ?? {}) as Record<string, ItemDecision>;
  const kept = report ? approvedItems(report.items, decisions) : [];
  const requested = supplementTotal(kept);
  const printable = report ? canPrint(report.items.map((_, i) => decisions[String(i)] === "approved"), sup.attested) : false;
  const history = (sup.history ?? []) as { at: string; event: string }[];

  const save = async (patch: Partial<Sup>, event?: string) => {
    const { error } = await supabase.from("supplements").update({ ...patch, ...(event ? { history: [...history, { at: new Date().toISOString(), event }] } : {}) } as never).eq("id", sup.id);
    if (error) { toast.error(error.message); return false; }
    await qc.invalidateQueries({ queryKey: ["supplements"] }); return true;
  };

  const run = async () => {
    if (!(await save({ ...f, loss_date: f.loss_date || null }))) return;
    if (!f.carrier_estimate_text.trim() && photos.length === 0) { toast.error("Paste the carrier estimate or add photos first."); return; }
    setRunning(true);
    try { await runMacyOnSupplement({ data: { supplementId: sup.id, ...extra, photos } }); toast.success("Macy finished. Review each item below."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Macy couldn't finish."); }
    setRunning(false); await qc.invalidateQueries({ queryKey: ["supplements"] });
  };

  const decide = (i: number, d: ItemDecision) => {
    const next = { ...decisions, [String(i)]: d };
    const total = report ? supplementTotal(approvedItems(report.items, next)) : null;
    void save({ item_decisions: next as never, attested: false, requested_amount: total }, `${d === "approved" ? "Approved" : "Rejected"}: ${report?.items[i]?.description}`);
  };

  const field = (k: keyof typeof f, label: string, type = "text") => <label className="text-xs font-medium">{label}<Input className="mt-1 h-9" type={type} value={f[k]} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))} onBlur={() => void save({ [k]: k === "loss_date" ? (f[k] || null) : f[k] } as Partial<Sup>)} /></label>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={onBack}>← All supplements</Button>
        <span className="font-mono text-xs text-muted-foreground">{sup.order_no}{sup.job_rec_id ? ` · job ${sup.job_rec_id}` : ""}</span>
        <label className="ml-auto flex items-center gap-2 text-sm">Status
          <select className="h-9 rounded-md border border-input bg-background px-2" value={sup.status} onChange={(e) => void save({ status: e.target.value }, `Status → ${e.target.value}`)}>
            {SUPPLEMENT_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select></label>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Claim details</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {sup.job_rec_id && <p className="text-xs text-muted-foreground">Customer and address came from job {sup.job_rec_id}. Claim number, carrier and date of loss aren't stored on jobs yet, so enter them once here.</p>}
              <SupplementEvidence supplementId={sup.id} stamp={sup.updated_at}
                onUseMeasurements={(t) => { setExtra((p) => ({ ...p, measurements: p.measurements.includes(t) ? p.measurements : [p.measurements.trim(), t].filter(Boolean).join("\n").slice(0, 4000) })); toast.success("Saved measurements added below. Check them before running."); }}
                onUseLocation={(loc) => setExtra((p) => ({ ...p, city: p.city || loc.city, state: p.state || loc.state }))} />
              <div className="grid gap-3 sm:grid-cols-2">{field("customer", "Customer")}{field("address", "Property address")}{field("carrier", "Insurance carrier")}{field("claim_number", "Claim number")}{field("loss_date", "Date of loss", "date")}{field("adjuster_email", "Adjuster email", "email")}</div>
              <div className="grid gap-3 sm:grid-cols-3">{(["city", "county", "state"] as const).map((k) => <label key={k} className="text-xs font-medium capitalize">{k}<Input className="mt-1 h-9" value={extra[k]} onChange={(e) => setExtra((p) => ({ ...p, [k]: e.target.value }))} /></label>)}</div>
              <label className="block text-xs font-medium">Carrier estimate / loss report (paste the text)<Textarea className="mt-1 min-h-32" value={f.carrier_estimate_text} onChange={(e) => setF((p) => ({ ...p, carrier_estimate_text: e.target.value }))} onBlur={() => void save({ carrier_estimate_text: f.carrier_estimate_text })} /></label>
              <label className="block text-xs font-medium">Roof measurements (squares, pitch, ridge, valleys…)<Textarea className="mt-1" value={extra.measurements} onChange={(e) => setExtra((p) => ({ ...p, measurements: e.target.value }))} /></label>
              <label className="block text-xs font-medium">Your price sheet (optional)<Textarea className="mt-1" value={extra.priceSheet} onChange={(e) => setExtra((p) => ({ ...p, priceSheet: e.target.value }))} /></label>
              <label className="block text-xs font-medium">Notes for Macy<Textarea className="mt-1" value={f.notes} onChange={(e) => setF((p) => ({ ...p, notes: e.target.value }))} onBlur={() => void save({ notes: f.notes })} /></label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm hover:bg-muted"><Upload className="h-4 w-4" />Add photos ({photos.length}/12)
                  <input type="file" accept="image/*" multiple className="hidden" onChange={async (e) => { const files = [...(e.target.files ?? [])].slice(0, 12 - photos.length); const s = await Promise.all(files.map(shrink)); setPhotos((p) => [...p, ...s].slice(0, 12)); e.target.value = ""; }} /></label>
                {photos.length > 0 && <Button size="sm" variant="ghost" onClick={() => setPhotos([])}>Clear photos</Button>}
                <Button className="ml-auto" disabled={running} onClick={() => void run()}><Bot />{running ? "Macy is working… (about a minute)" : report ? "Run Macy again" : "Run Macy"}</Button>
              </div>
              {photos.length > 0 && <div className="flex flex-wrap gap-2">{photos.map((p, i) => <figure key={i} className="text-center text-[10px]"><img src={p.dataUrl} alt={p.name} className="h-16 w-16 rounded object-cover" /><figcaption>Photo {i + 1}</figcaption></figure>)}</div>}
              <p className="text-[11px] text-muted-foreground">Only what is on this screen is sent for analysis. Photos you add here are sent for this run only and aren't saved; saved lead photos are not read unless you add them here. The analysis reads pasted text; it isn't connected to Xactimate. Results are suggestions, not a coverage or code decision.</p>
            </CardContent></Card>

          {report && <Card><CardHeader><CardTitle className="text-base">Macy's suggested items: approve or reject each</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {report.items.map((it, i) => { const d = decisions[String(i)]; return (
                <div key={i} className={`rounded-md border p-3 ${d === "approved" ? "border-kpi-green/60 bg-kpi-green/5" : d === "rejected" ? "border-border opacity-50" : "border-border"}`}>
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1"><strong>{it.category} · {it.description}</strong>
                      <div className="text-xs text-muted-foreground">{it.quantity ?? "qty needed"} {it.unit}{it.formula ? ` (${it.formula})` : ""} × {it.unitPrice != null ? usd(it.unitPrice) : "price needed"} · {it.priceSource === "macy_estimate" ? "AI price estimate, check a current price list" : it.priceSource === "carrier_estimate" ? "price from carrier estimate" : it.priceSource === "roofer_price_sheet" ? "price from your sheet" : "no price"}</div></div>
                    <Badge variant={it.evidence === "supported" ? "secondary" : "outline"}>{it.evidence === "supported" ? "Proof shown" : it.evidence === "partial" ? "Partial proof" : "Proof missing"}</Badge>
                  </div>
                  <p className="mt-1">{it.reason}</p>
                  {it.evidence !== "supported" && <p className="mt-1 text-xs text-destructive">Needed: {it.evidenceNeeded}</p>}
                  {it.codeReference && <p className="mt-1 text-xs text-muted-foreground">Code: {it.codeReference} (not verified — confirm with the local building department)</p>}
                  <div className="mt-2 flex gap-2"><Button size="sm" variant={d === "approved" ? "default" : "outline"} onClick={() => decide(i, "approved")}><Check />Approve</Button><Button size="sm" variant={d === "rejected" ? "secondary" : "ghost"} onClick={() => decide(i, "rejected")}><X />Reject</Button></div>
                </div>); })}
              {report.missingEvidence.length > 0 && <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3"><p className="flex items-center gap-1 font-semibold"><AlertTriangle className="h-4 w-4" />Missing evidence</p><ul className="ml-5 list-disc text-xs">{report.missingEvidence.map((m, i) => <li key={i}>{m}</li>)}</ul></div>}
              {report.jurisdiction.codeNotes.length > 0 && <div className="rounded-md border border-border p-3 text-xs"><p className="font-semibold">Code items to verify ({report.jurisdiction.city}, {report.jurisdiction.state})</p>{report.jurisdiction.codeNotes.map((c, i) => <p key={i}>• {c.requirement} — {c.codeReference}. Verify with: {c.whereToVerify}</p>)}</div>}
            </CardContent></Card>}

          {report && <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><FileText className="h-5 w-5 text-ink-primary" />Supplement package</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>{kept.length} approved {kept.length === 1 ? "item" : "items"} · requested total {usd(requested)} <span className="text-xs text-muted-foreground">(items missing a quantity or price aren't counted)</span></p>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={sup.attested} onChange={(e) => void save({ attested: e.target.checked }, e.target.checked ? "Contractor signed responsibility statement" : "Responsibility statement withdrawn")} />I confirm I have photos or documents proving each approved item, and I'm responsible for what's submitted.</label>
              <div className="flex flex-wrap gap-2">
                <Button disabled={!printable} onClick={() => { void save({ status: "Ready for Submission" }, "Package prepared"); setTimeout(() => window.print(), 50); }}><Printer />Print / save package</Button>
                <Button variant="outline" disabled title="Connecting your Gmail or Outlook is the next step"><Mail />Email adjuster (mailbox not connected yet)</Button>
              </div>
              {!printable && <p className="text-xs text-muted-foreground">Approve at least one item and tick the statement to print.</p>}
              <label className="block text-xs font-medium">Cover letter to the adjuster<Textarea className="mt-1 min-h-48 font-mono text-xs" readOnly value={report.coverLetter} /></label>
              <div id="supplement-print" className="hidden print:block">
                <h1>Supplement request — {f.address}</h1><p>Claim {f.claim_number} · {f.carrier} · Date of loss {f.loss_date}</p>
                <table><tbody>{kept.map((it, i) => <tr key={i}><td>{it.category}</td><td>{it.description}</td><td>{it.quantity} {it.unit}</td><td>{it.unitPrice != null ? usd(it.unitPrice) : ""}</td><td>{it.reason}</td></tr>)}</tbody></table>
                <p>Requested total: {usd(requested)}</p><pre style={{ whiteSpace: "pre-wrap" }}>{report.coverLetter}</pre>
              </div>
            </CardContent></Card>}
        </div>

        <div className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Amounts</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <AmountField label="Original carrier estimate" value={sup.carrier_amount} onSave={(v) => save({ carrier_amount: v }, "Carrier estimate amount updated")} />
              <p className="flex justify-between"><span>Requested supplement</span><strong>{usd(sup.requested_amount)}</strong></p>
              <ApprovedField sup={sup} onSave={save} />
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Order</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm"><p className="flex justify-between"><span>Macy supplement</span><strong>{usd(sup.price_cents / 100)}</strong></p><p className="text-xs text-muted-foreground">Order {sup.order_no}.{sup.paid_at ? ` Paid ${new Date(sup.paid_at).toLocaleDateString()}.` : ""}</p><SupplementCheckout supplementId={sup.id} paid={sup.paid} /></CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Activity</CardTitle></CardHeader>
            <CardContent className="max-h-80 space-y-1 overflow-y-auto text-xs">{[...history].reverse().map((h, i) => <p key={i}><span className="text-muted-foreground">{new Date(h.at).toLocaleString()}</span> · {h.event}</p>)}</CardContent></Card>
        </div>
      </div>
    </div>
  );
}

function AmountField({ label, value, onSave }: { label: string; value: number | null; onSave: (v: number | null) => Promise<boolean> }) {
  const [v, setV] = useState(value?.toString() ?? "");
  return <label className="block text-xs font-medium">{label}<Input className="mt-1 h-9" type="number" min={0} step="0.01" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => void onSave(v === "" ? null : Number(v))} /></label>;
}

function ApprovedField({ sup, onSave }: { sup: Sup; onSave: (p: Partial<Sup>, e?: string) => Promise<boolean> }) {
  const [amt, setAmt] = useState(sup.approved_amount?.toString() ?? "");
  const [note, setNote] = useState(sup.approval_note);
  return <div className="space-y-2 rounded-md border border-border p-2">
    <p className="text-xs font-medium">Approved amount (only after the carrier approves in writing)</p>
    <Input className="h-9" type="number" min={0} step="0.01" placeholder="Amount" value={amt} onChange={(e) => setAmt(e.target.value)} />
    <Input className="h-9" placeholder="Proof, e.g. adjuster email of 11/2" value={note} onChange={(e) => setNote(e.target.value)} />
    <Button size="sm" variant="outline" className="w-full" onClick={() => { if (amt && !note.trim()) { toast.error("Note how the approval was documented first."); return; } void onSave({ approved_amount: amt ? Number(amt) : null, approval_note: note }, amt ? `Approved amount recorded: $${amt} (${note})` : "Approved amount cleared"); }}><ShieldCheck />Save approval</Button>
  </div>;
}

function WritersPanel() {
  const [q, setQ] = useState("");
  return <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Search className="h-5 w-5 text-ink-primary" />Find a Supplement Writer</CardTitle></CardHeader>
    <CardContent className="space-y-3 text-sm">
      <Input placeholder="Search by service, specialty or location" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="text-muted-foreground">Coming next: the independent writer directory from Storm Buddy Writer Market, with each writer's own prices. It lives in that app's own records, so I need to connect the two before writers can show up here. For now, writers are still on Writer Market.</p>
      <Button variant="outline" asChild><Link to="/dashboard/marketplace">Open Marketplace</Link></Button>
    </CardContent></Card>;
}

