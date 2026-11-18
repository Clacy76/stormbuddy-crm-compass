import { useEffect, useState } from "react";
import { FileText, Mail, Plus, Printer, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { usd } from "@/lib/demo-data";
import { DESIGNS, STARTERS, lineTotal, newDetails, toPlainText, totals, type DesignId, type ProposalDetails, type StarterId } from "@/lib/proposal-builder";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LeadEmail } from "@/components/app/PersonalMail";

interface Who { customer: string; address: string; phone?: string; email?: string }

/** The finished, designed proposal page. Same markup on screen and in print. */
export function ProposalDocument({ d, who, company, date }: { d: ProposalDetails; who: Who; company: string; date: string }) {
  const t = totals(d);
  const head = {
    classic: "bg-[var(--brand-navy)] text-primary-foreground px-8 py-6",
    modern: "border-b-4 border-primary px-8 py-6",
    bold: "bg-gradient-to-r from-primary to-[var(--brand-navy)] text-primary-foreground px-8 py-10",
    insurance: "bg-[var(--brand-navy)] text-primary-foreground px-8 py-6 border-b-4 border-primary",
  }[d.design];
  return (
    <div className="mx-auto max-w-3xl overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-sm">
      <div className={head}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className={`text-xs font-bold uppercase tracking-widest ${d.design === "modern" ? "text-primary" : "opacity-80"}`}>{company}</p>
            <h2 className={`font-display font-extrabold ${d.design === "bold" ? "text-4xl" : "text-3xl"}`}>{d.title || "Proposal"}</h2>
          </div>
          <div className="text-right text-xs opacity-80"><p>Proposal date {date}</p><p>Valid {d.validDays} days</p></div>
        </div>
      </div>
      <div className="space-y-5 px-8 py-6 text-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Prepared for</p><p className="font-semibold">{who.customer}</p><p>{who.address}</p>{who.phone && <p>{who.phone}</p>}{who.email && <p>{who.email}</p>}</div>
          {d.design === "insurance" && (d.carrier || d.claimNo) && (
            <div className="rounded-md border border-primary/40 bg-primary/5 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-primary">Insurance claim</p>{d.carrier && <p>Carrier: <b>{d.carrier}</b></p>}{d.claimNo && <p>Claim #: <b>{d.claimNo}</b></p>}</div>
          )}
          {d.design === "bold" && <div className="rounded-lg bg-primary/10 p-4 text-right"><p className="text-[10px] font-bold uppercase text-primary">Your investment</p><p className="font-display text-3xl font-extrabold text-primary">{usd(t.total)}</p></div>}
        </div>
        {d.intro && <p className="whitespace-pre-wrap">{d.intro}</p>}
        <table className="w-full text-sm">
          <thead><tr className={d.design === "modern" ? "border-b-2 border-primary text-left" : "bg-muted text-left"}><th className="p-2">Scope of work</th><th className="p-2 text-right">Qty</th><th className="p-2 text-right">Price</th><th className="p-2 text-right">Amount</th></tr></thead>
          <tbody>{d.items.map((i, k) => <tr key={k} className="border-b border-border"><td className="p-2">{i.desc}</td><td className="p-2 text-right">{i.qty} {i.unit}</td><td className="p-2 text-right">{usd(Number(i.price) || 0)}</td><td className="p-2 text-right">{usd(lineTotal(i))}</td></tr>)}</tbody>
        </table>
        <div className="ml-auto w-64 space-y-1">
          <Row k="Subtotal" v={usd(t.subtotal)} />
          {t.discount > 0 && <Row k="Discount" v={`−${usd(t.discount)}`} />}
          {t.tax > 0 && <Row k={`Tax (${d.taxPct}%)`} v={usd(t.tax)} />}
          <div className="flex justify-between border-t-2 border-primary pt-1 text-base font-extrabold"><span>Total</span><span>{usd(t.total)}</span></div>
          {t.deposit > 0 && <><Row k="Deposit due" v={usd(t.deposit)} /><Row k="Balance" v={usd(t.balance)} /></>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Terms</p><p className="whitespace-pre-wrap">{d.terms}</p></div>
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Warranty</p><p className="whitespace-pre-wrap">{d.warranty}</p></div>
        </div>
        <div className="grid gap-8 pt-6 sm:grid-cols-2">
          <div className="border-t border-foreground/60 pt-1 text-xs text-muted-foreground">Homeowner signature &amp; date</div>
          <div className="border-t border-foreground/60 pt-1 text-xs text-muted-foreground">{company} &amp; date</div>
        </div>
      </div>
    </div>
  );
}
const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between"><span className="text-muted-foreground">{k}</span><span>{v}</span></div>;

export function printProposal(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("printing");
  window.print();
  window.setTimeout(() => el.classList.remove("printing"), 500);
}

/** Build-a-proposal card for one lead. */
export function ProposalBuilder({ leadId, who, onSaved }: { leadId: string; who: Who; onSaved?: () => void }) {
  const { active, userId } = useCompany();
  const [d, setD] = useState<ProposalDetails | null>(null);
  const [squares, setSquares] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [emailDraft, setEmailDraft] = useState<{ key: number; proposalId: number; subject: string; body: string } | null>(null);
  const [extra, setExtra] = useState<string[]>([]);
  useEffect(() => {
    // Latest saved siding / roof-line quantities per building, shown so prices can be filled from real measurements.
    supabase.from("exterior_measurements").select("structure,kind,results").eq("company_id", active.companyId).eq("lead_rec_id", leadId).in("kind", ["siding", "wall", "roof_lines"]).order("created_at", { ascending: false })
      .then(({ data }) => {
        const seen = new Set<string>(); const out: string[] = [];
        for (const r of data ?? []) { const k = `${r.structure}|${r.kind}`; if (seen.has(k)) continue; seen.add(k); const x = r.results as any;
          out.push(r.kind === "roof_lines" ? `${r.structure}: drip edge ${Math.round(x.dripEdge)} ft, starter ${Math.round(x.starter)} ft, ridge cap ${Math.round(x.ridgeCap)} ft, valleys ${Math.round(x.valleys)} ft` : `${r.structure}: ${r.kind === "wall" ? "walls" : "siding"} ${Math.round(x.sqft)} sq ft (${(x.squares).toFixed(2)} sq)`); }
        setExtra(out);
      });
  }, [active.companyId, leadId]);

  useEffect(() => {
    supabase.from("roof_measurements").select("squares_waste").eq("company_id", active.companyId).eq("lead_rec_id", leadId).eq("status", "done").order("created_at", { ascending: false }).limit(1)
      .then(({ data }) => setSquares(data?.[0]?.squares_waste ? Number(data[0].squares_waste) : null));
  }, [active.companyId, leadId]);

  const set = <K extends keyof ProposalDetails>(k: K, v: ProposalDetails[K]) => setD((x) => (x ? { ...x, [k]: v } : x));
  const setItem = (i: number, patch: Partial<ProposalDetails["items"][number]>) => setD((x) => x && { ...x, items: x.items.map((it, k) => (k === i ? { ...it, ...patch } : it)) });

  const save = async (prepareEmail = false) => {
    if (!d) return;
    setSaving(true);
    const t = totals(d);
    const body = toPlainText(d, usd);
    const { data: savedProposal, error } = await supabase.from("proposals").insert({
      company_id: active.companyId, created_by: userId, address: who.address, customer: who.customer, lead_rec_id: leadId,
      summary: `${d.title} · ${usd(t.total)}`, body, details: d as never,
    }).select("id").single();
    setSaving(false);
    if (error || !savedProposal) { toast.error(`Could not save: ${error?.message ?? "No saved proposal was returned"}`); return; }
    if (prepareEmail) setEmailDraft({ key: Date.now(), proposalId: savedProposal.id, subject: `Proposal for ${who.address}`, body });
    toast.success(prepareEmail ? "Proposal saved. Review the email draft below." : "Proposal saved");
    setD(null);
    onSaved?.();
  };

  const emailEditor = emailDraft && <section className="rounded-lg border border-border bg-card p-4">
    <div className="mb-3 flex items-center justify-between gap-2"><div><h3 className="font-display font-bold">Email proposal</h3><p className="text-xs text-muted-foreground">Review the recipient and proposal text, and attach a PDF if wanted. Nothing sends until you click Send and your mail provider accepts it.</p></div><Button variant="ghost" size="sm" onClick={() => setEmailDraft(null)}>Close</Button></div>
    <LeadEmail key={emailDraft.key} companyId={active.companyId} leadId={leadId} leadEmail={who.email} userId={userId} proposalId={emailDraft.proposalId} initialSubject={emailDraft.subject} initialBody={emailDraft.body} />
  </section>;

  if (!d) return (
    <>
      <Card className="p-4">
        <div className="flex items-center gap-2"><FileText className="h-4 w-4 text-primary" /><h3 className="font-bold">Create a proposal</h3></div>
        <p className="mt-1 text-xs text-muted-foreground">Pick a starting scope — you'll choose a design and fill in prices next.{squares ? ` Quantities use the saved roof measurement (${squares} squares with waste).` : " Measure the roof first to fill in squares automatically."}</p>
        {extra.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">{extra.map((t) => <li key={t}>{t}</li>)}</ul>}
        <div className="mt-3 flex flex-wrap gap-2">{STARTERS.map((s) => <Button key={s.id} size="sm" variant="outline" onClick={() => setD(newDetails(s.id as StarterId, squares))}><Plus className="h-3.5 w-3.5" />{s.name}</Button>)}</div>
      </Card>
      {emailEditor}
    </>
  );

  const t = totals(d);
  return (
    <>
    <Card className="space-y-4 p-4">
      <div className="flex items-center justify-between"><h3 className="font-bold">New proposal</h3><Button size="icon" variant="ghost" onClick={() => setD(null)} aria-label="Cancel proposal"><X className="h-4 w-4" /></Button></div>
      <div>
        <Label>Design</Label>
        <div className="mt-1 grid gap-2 sm:grid-cols-4">{DESIGNS.map((x) => (
          <button key={x.id} type="button" onClick={() => set("design", x.id as DesignId)} className={`rounded-lg border p-2 text-left text-xs transition ${d.design === x.id ? "border-primary bg-primary/10 ring-2 ring-primary/40" : "border-border hover:border-primary/50"}`}>
            <DesignThumb id={x.id} /><p className="mt-1.5 font-bold">{x.name}</p><p className="text-muted-foreground">{x.hint}</p>
          </button>))}</div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Title</Label><Input value={d.title} onChange={(e) => set("title", e.target.value)} /></div>
        <div><Label>Valid for (days)</Label><Input type="number" value={d.validDays} onChange={(e) => set("validDays", Number(e.target.value))} /></div>
        {d.design === "insurance" && <><div><Label>Insurance carrier</Label><Input value={d.carrier ?? ""} onChange={(e) => set("carrier", e.target.value)} /></div><div><Label>Claim #</Label><Input value={d.claimNo ?? ""} onChange={(e) => set("claimNo", e.target.value)} /></div></>}
      </div>
      <div><Label>Opening note</Label><Textarea rows={2} value={d.intro} onChange={(e) => set("intro", e.target.value)} /></div>
      <div>
        <Label>Scope &amp; prices</Label>
        <div className="mt-1 space-y-2">{d.items.map((it, i) => (
          <div key={i} className="grid grid-cols-[1fr_70px_60px_90px_80px_auto] items-center gap-1.5 text-xs">
            <Input value={it.desc} onChange={(e) => setItem(i, { desc: e.target.value })} aria-label="Description" />
            <Input type="number" value={it.qty} onChange={(e) => setItem(i, { qty: Number(e.target.value) })} aria-label="Quantity" />
            <Input value={it.unit} onChange={(e) => setItem(i, { unit: e.target.value })} aria-label="Unit" />
            <Input type="number" value={it.price} onChange={(e) => setItem(i, { price: Number(e.target.value) })} aria-label="Unit price" />
            <span className="text-right font-semibold">{usd(lineTotal(it))}</span>
            <Button size="icon" variant="ghost" onClick={() => set("items", d.items.filter((_, k) => k !== i))} aria-label="Remove line"><Trash2 className="h-3.5 w-3.5" /></Button>
          </div>))}</div>
        <Button size="sm" variant="ghost" className="mt-1" onClick={() => set("items", [...d.items, { desc: "", qty: 1, unit: "job", price: 0 }])}><Plus className="h-3.5 w-3.5" />Add line</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><Label>Discount ($)</Label><Input type="number" value={d.discount} onChange={(e) => set("discount", Number(e.target.value))} /></div>
        <div><Label>Tax (%)</Label><Input type="number" value={d.taxPct} onChange={(e) => set("taxPct", Number(e.target.value))} /></div>
        <div><Label>Deposit ($)</Label><Input type="number" value={d.deposit} onChange={(e) => set("deposit", Number(e.target.value))} /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Terms</Label><Textarea rows={2} value={d.terms} onChange={(e) => set("terms", e.target.value)} /></div>
        <div><Label>Warranty</Label><Textarea rows={2} value={d.warranty} onChange={(e) => set("warranty", e.target.value)} /></div>
      </div>
      <p className="text-sm font-bold">Total {usd(t.total)}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void save()} disabled={saving}><Save className="h-4 w-4" />{saving ? "Saving…" : "Save proposal"}</Button>
        <Button variant="outline" onClick={() => void save(true)} disabled={saving}><Mail className="h-4 w-4" />Email proposal</Button>
        <Button variant="outline" onClick={() => printProposal("proposal-print")}><Printer className="h-4 w-4" />Print / PDF</Button>
      </div>
      <div className="rounded-lg bg-muted/40 p-3">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Live preview</p>
        <div id="proposal-print"><ProposalDocument d={d} who={who} company={active.name} date={new Date().toLocaleDateString()} /></div>
      </div>
    </Card>
    {emailEditor}
    </>
  );
}

function DesignThumb({ id }: { id: DesignId }) {
  return (
    <div className="h-14 overflow-hidden rounded border border-border bg-card">
      {id === "classic" && <div className="h-4 bg-[var(--brand-navy)]" />}
      {id === "modern" && <div className="h-4 border-b-2 border-primary" />}
      {id === "bold" && <div className="h-6 bg-gradient-to-r from-primary to-[var(--brand-navy)]" />}
      {id === "insurance" && <><div className="h-4 border-b-2 border-primary bg-[var(--brand-navy)]" /><div className="ml-auto mr-1 mt-1 h-3 w-8 rounded-sm border border-primary/50 bg-primary/10" /></>}
      <div className="mx-1.5 mt-1.5 space-y-1"><div className="h-1 w-3/4 rounded bg-muted" /><div className="h-1 w-1/2 rounded bg-muted" /></div>
    </div>
  );
}
