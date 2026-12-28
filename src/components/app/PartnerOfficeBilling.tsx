import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Download, ImagePlus, Lock, Plus, Printer, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { InvoiceDocument } from "@/components/app/InvoiceDocument";
import { PageHead, Panel } from "@/components/app/P2";
import { printProposal } from "@/components/app/ProposalBuilder";
import { invoiceStatus } from "@/lib/accounting-ledger";
import { money } from "@/lib/finance-data";
import { invoiceLogoBytesMatchType, invoiceLogoFileError } from "@/lib/invoice-branding";
import { invoiceProblem, LETTER_KINDS, letterDraft, lineCents, linesTotal, serviceInvoiceLedger, sharedWork, TERMS, type LetterKind, type OfficeAction, type OfficeProfile, type OfficeState, type Persona, type ServiceLine, type TermId, type Work } from "@/lib/partner-office";

export type OfficeCtx = { state: OfficeState; persona: Persona; now: number; act: (a: OfficeAction, ok: string) => boolean };
export type Brand = { profile: OfficeProfile; logoUrl: string };

const selectCls = "mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground";
const today = () => new Date().toLocaleDateString("en-CA");
const cents = (n: number) => money(n / 100);

/** Local preview only: the picture stays in this browser tab and is never uploaded. */
export function LogoPicker({ brand, setLogo }: { brand: Brand; setLogo: (url: string) => void }) {
  const [error, setError] = useState("");
  async function choose(file: File | undefined) {
    if (!file) return;
    setError("");
    const invalid = invoiceLogoFileError(file);
    if (invalid) { setError(invalid); return; }
    if (!invoiceLogoBytesMatchType(new Uint8Array(await file.slice(0, 16).arrayBuffer()), file.type)) { setError("That file isn't really a PNG, JPEG, or WebP image."); return; }
    try { (await createImageBitmap(file)).close(); } catch { setError("That image is damaged and can't be opened."); return; }
    setLogo(URL.createObjectURL(file)); toast.success("Logo updated (demo only)");
  }
  return <div className="mb-4 rounded-md border border-border p-3">
    <div className="flex flex-wrap items-center gap-3"><BrandMark brand={brand} />
      <div className="min-w-0 flex-1"><p className="text-sm font-semibold">Company logo</p><p className="text-xs text-muted-foreground">PNG, JPEG, or WebP, 2 MB or smaller. Stays in this browser tab until reload.</p></div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" asChild><label className="cursor-pointer focus-within:ring-2 focus-within:ring-ring"><ImagePlus />{brand.logoUrl ? "Replace logo" : "Choose logo"}<input type="file" aria-label="Company logo file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /></label></Button>
        {brand.logoUrl && <Button size="sm" variant="ghost" onClick={() => { setLogo(""); setError(""); }}><Trash2 />Remove logo</Button>}
      </div></div>
    {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}{brand.logoUrl ? " The current logo is unchanged." : ""}</p>}
  </div>;
}

export function BrandMark({ brand }: { brand: Brand }) {
  return brand.logoUrl ? <img src={brand.logoUrl} alt="Example company logo" className="h-16 max-w-44 shrink-0 object-contain" />
    : <span role="img" aria-label="Example company logo" className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-primary text-xl font-bold text-primary-foreground">{brand.profile.logo}</span>;
}

/** Watermark lives inside the page so it is on the printed copy too. */
function Sample({ id, children }: { id: string; children: ReactNode }) {
  return <div id={id} className="relative overflow-hidden">
    <p className="mb-2 rounded-md border border-primary/40 bg-primary/10 px-3 py-1.5 text-center text-xs font-bold">DEMO SAMPLE · Fictional · Not sent, not payable</p>
    {children}
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center"><span className="-rotate-[28deg] select-none whitespace-nowrap font-display text-6xl font-extrabold text-foreground opacity-10 sm:text-8xl">DEMO SAMPLE</span></div>
  </div>;
}

async function logoPng(url: string) {
  const img = new Image(); img.src = url; await img.decode();
  const scale = Math.min(1, 600 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { data: canvas.toDataURL("image/png"), ratio: canvas.width / canvas.height };
}

/** Builds the sample PDF in the browser. */
async function downloadSample(name: string, brand: Brand, title: string, text: string, rows: string[][] = []) {
  try {
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ unit: "pt", format: "letter" });
    const mark = () => { pdf.setFontSize(64).setTextColor(225).text("DEMO SAMPLE", 130, 560, { angle: 35 }); pdf.setTextColor(30).setFontSize(10); };
    let y = 56; mark();
    if (brand.logoUrl) { const l = await logoPng(brand.logoUrl); const h = Math.min(48, 160 / l.ratio); pdf.addImage(l.data, "PNG", 48, y - 12, h * l.ratio, h); y += h + 14; }
    pdf.setFont("helvetica", "bold").setFontSize(16).text(brand.profile.name, 48, y); pdf.setFontSize(9).text("DEMO SAMPLE - fictional, not sent, not payable", 564, 56, { align: "right" });
    pdf.setFont("helvetica", "normal").text(pdf.splitTextToSize(brand.profile.contact, 500) as string[], 48, y + 16);
    pdf.setFont("helvetica", "bold").setFontSize(13).text(pdf.splitTextToSize(title, 516) as string[], 48, y + 52);
    pdf.setFont("helvetica", "normal").setFontSize(10); y += 84;
    const next = (h: number) => { if (y + h > 740) { pdf.addPage(); mark(); y = 56; } };
    for (const r of rows) {
      const first = pdf.splitTextToSize(r[0] ?? "", 270) as string[]; next(first.length * 14 + 6);
      pdf.text(first, 48, y); [380, 470, 564].forEach((x, i) => pdf.text(r[i + 1] ?? "", x, y, { align: "right" })); y += first.length * 14 + 6;
    }
    if (rows.length) y += 12;
    for (const line of pdf.splitTextToSize(text, 516) as string[]) { next(14); pdf.text(line, 48, y); y += 14; }
    pdf.save(name);
  } catch { toast.error("The sample couldn't be created. Try Print instead."); }
}

const Export = ({ printId, onDownload }: { printId: string; onDownload: () => void }) => <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => printProposal(printId)}><Printer />Print sample</Button><Button size="sm" variant="outline" onClick={onDownload}><Download />Download sample PDF</Button></div>;
const companyOf = (s: OfficeState, w: Work) => s.contractors.find((c) => c.id === w.contractorId)!;

export function Invoices({ ctx }: { ctx: OfficeCtx }) {
  const rows = sharedWork(ctx.state, ctx.persona);
  return <div className="space-y-5">
    <PageHead title="Invoices" sub="Your service invoices to contractors, for shared jobs with an approved quote. Separate from claim amounts and referral earnings." />
    <Panel title="Shared jobs"><ul className="divide-y divide-border">{rows.map((w) => {
      const c = companyOf(ctx.state, w), ledger = serviceInvoiceLedger(w, c.company), ready = w.quote === "approved";
      return <li key={w.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="min-w-0"><p className="font-semibold text-ink">{c.company} <span className="font-mono text-xs font-normal text-muted-foreground">{w.id}</span></p>
        <p className="text-sm text-muted-foreground">{w.type} · {ready && w.quoteCents ? `approved quote ${cents(w.quoteCents)}` : "quote not approved yet"}</p>
        {w.invoice && <p className="text-xs text-muted-foreground">{w.invoice.number} · due {w.invoice.due}</p>}</div>
        <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{!w.invoice ? "No invoice" : !ledger ? "Quote changed" : ledger.paid ? "Paid · simulated" : invoiceStatus(ledger, today())}</Badge>
          {ready || w.invoice ? <Button size="sm" variant="outline" asChild><Link to="/partner-office" search={{ view: "invoices", job: w.id }} aria-label={`${w.invoice ? "Open" : "Draft"} invoice for ${w.id}`}>{w.invoice ? "Open invoice" : "Draft invoice"}</Link></Button> : <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" />Needs approved quote</span>}</div></li>; })}</ul>
      {!rows.length && <p className="text-sm text-muted-foreground">No shared jobs.</p>}</Panel>
  </div>;
}

type Row = { description: string; qty: string; price: string };
export function InvoiceEditor({ ctx, w, brand }: { ctx: OfficeCtx; w: Work; brand: Brand }) {
  const c = companyOf(ctx.state, w), saved = w.invoice;
  const [rows, setRows] = useState<Row[]>(() => (saved?.lines ?? [{ description: `${w.type} preparation service`, qty: 1, unitCents: w.quoteCents ?? 0 }]).map((l) => ({ description: l.description, qty: String(l.qty), price: (l.unitCents / 100).toFixed(2) })));
  const [terms, setTerms] = useState<TermId>(saved?.terms ?? "net15");
  const lines: ServiceLine[] = rows.map((r) => ({ description: r.description, qty: Number(r.qty), unitCents: Math.round(Number(r.price) * 100) }));
  const problem = invoiceProblem(w, lines), ledger = serviceInvoiceLedger(w, c.company);
  const dirty = !saved || saved.terms !== terms || JSON.stringify(saved.lines) !== JSON.stringify(lines.map((l) => ({ ...l, description: l.description.trim() })));
  const set = (i: number, patch: Partial<Row>) => setRows((all) => all.map((r, n) => n === i ? { ...r, ...patch } : r));
  const printId = `partner-print-invoice-${w.id}`;
  const footer = `Service fee owed by the contractor directly to ${brand.profile.name}, for job ${w.id}. It is not an insurance claim amount and doesn't depend on a claim result. StormBuddy doesn't collect or hold this money. Demo sample only.`;
  const billTo = `Attn ${c.contact} · ${c.email}`;
  return <div className="space-y-5">
    <Button variant="outline" size="sm" asChild><Link to="/partner-office" search={{ view: "invoices" }}>← Invoices</Link></Button>
    <PageHead title={`Service invoice · ${w.id}`} sub={`${c.company} · approved quote ${w.quote === "approved" && w.quoteCents ? cents(w.quoteCents) : "not in place"}`} />
    <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
      <Panel title="Invoice details" action={<Badge variant="outline">Demo only</Badge>}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); ctx.act({ type: "saveInvoice", id: w.id, lines, terms, today: today() }, "Invoice draft saved, not sent"); }}>
          <fieldset disabled={Boolean(saved?.paidOn)} className="space-y-3">
            {rows.map((r, i) => <div key={i} className="rounded-md border border-border p-3"><label className="block text-xs font-medium">Description<Input aria-label={`Line ${i + 1} description`} className="mt-1 h-9" maxLength={160} value={r.description} onChange={(e) => set(i, { description: e.target.value })} /></label>
              <div className="mt-2 grid grid-cols-[1fr_1.4fr_auto] items-end gap-2"><label className="text-xs font-medium">Qty<Input aria-label={`Line ${i + 1} quantity`} className="mt-1 h-9" type="number" min="0.01" step="0.01" value={r.qty} onChange={(e) => set(i, { qty: e.target.value })} /></label><label className="text-xs font-medium">Unit price ($)<Input aria-label={`Line ${i + 1} unit price`} className="mt-1 h-9" type="number" min="0.01" step="0.01" value={r.price} onChange={(e) => set(i, { price: e.target.value })} /></label>
                <Button type="button" size="icon" variant="ghost" aria-label={`Remove line ${i + 1}`} disabled={rows.length === 1} onClick={() => setRows((all) => all.filter((_, n) => n !== i))}><Trash2 /></Button></div>
              <p className="mt-1 text-right text-xs text-muted-foreground">Line total {cents(lineCents(lines[i]!) || 0)}</p></div>)}
            <Button type="button" size="sm" variant="outline" onClick={() => setRows((all) => [...all, { description: "", qty: "1", price: "" }])}><Plus />Add line</Button>
            <label className="block text-xs font-medium">Payment terms<select aria-label="Payment terms" className={selectCls} value={terms} onChange={(e) => setTerms(e.target.value as TermId)}>{(Object.keys(TERMS) as TermId[]).map((t) => <option key={t} value={t}>{TERMS[t].label}</option>)}</select></label>
          </fieldset>
          <p className="flex justify-between text-sm font-bold"><span>Total</span><span aria-label="Invoice total">{cents(linesTotal(lines) || 0)}</span></p>
          {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
          {!saved?.paidOn && <Button type="submit" size="sm" disabled={Boolean(problem)}>{saved ? "Update draft invoice" : "Create draft invoice"}</Button>}
        </form>
        {ledger && saved && <div className="mt-4 border-t border-border pt-3"><Button size="sm" variant="outline" onClick={() => ctx.act({ type: "markPaid", id: w.id, on: saved.paidOn ? null : today() }, saved.paidOn ? "Marked unpaid" : "Marked paid")}>{saved.paidOn ? "Simulate: mark unpaid" : "Simulate: mark paid"}</Button><p className="mt-2 text-xs text-muted-foreground">Changes the sample only. No payment is taken or recorded anywhere.</p></div>}
      </Panel>
      <div className="min-w-0 space-y-3">{ledger && saved ? <>
        {dirty && <p role="status" className="text-sm text-muted-foreground">The preview shows the saved draft. Update it to include your edits.</p>}
        <Export printId={printId} onDownload={() => void downloadSample(`${saved.number}-SAMPLE.pdf`, brand, `Service invoice ${saved.number}`, [`Bill to: ${c.company}`, billTo, `Issued ${saved.date} · Due ${saved.due} · ${TERMS[saved.terms].label}`, `Total: ${cents(linesTotal(saved.lines))}`, `Balance: ${saved.paidOn ? "$0.00 (simulated payment)" : cents(linesTotal(saved.lines))}`, "", footer].join("\n"), [["Description", "Qty", "Unit price", "Amount"], ...saved.lines.map((l) => [l.description, String(l.qty), cents(l.unitCents), cents(lineCents(l))])])} />
        <Sample id={printId}><InvoiceDocument invoice={ledger} company={brand.profile.name} logoUrl={brand.logoUrl || undefined} today={today()} details={{ lines: saved.lines.map((l) => ({ description: l.description, qty: l.qty, unitPrice: l.unitCents / 100, amount: lineCents(l) / 100 })), from: brand.profile.contact, billTo, terms: TERMS[saved.terms].label, footer }} /></Sample></>
        : <Panel title="Invoice preview"><p className="text-sm text-muted-foreground">{saved ? "The quote changed after this invoice was saved. Update the lines to match the newly approved quote." : "Create the draft to see the branded invoice."}</p></Panel>}</div>
    </div>
  </div>;
}

export function LetterEditor({ ctx, w, brand }: { ctx: OfficeCtx; w: Work; brand: Brand }) {
  const c = companyOf(ctx.state, w), name = brand.profile.name;
  const [kind, setKind] = useState<LetterKind>("request");
  const [text, setText] = useState(() => letterDraft("request", w, c, name));
  const [insurer, setInsurer] = useState({ company: "", contact: "", email: "" });
  const pick = (k: LetterKind) => { setKind(k); setText(letterDraft(k, w, c, name)); };
  const to = kind === "insurer" ? insurer : { company: c.company, contact: c.contact, email: c.email };
  const printId = `partner-print-letter-${w.id}`;
  return <div className="space-y-5">
    <Button variant="outline" size="sm" asChild><Link to="/partner-office" search={{ view: "documents", contractor: w.contractorId }}>← Documents & Messages</Link></Button>
    <PageHead title={`Correspondence · ${w.id}`} sub={`Branded drafts for this shared job with ${c.company}. Nothing can be sent from this preview.`} />
    <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
      <div className="space-y-4"><Panel title="Draft" action={<Badge variant="outline">Sending is off</Badge>}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); ctx.act({ type: "letter", id: w.id, kind, insurer, ...text }, "Draft saved, not sent"); }}>
          <label className="block text-xs font-medium">Template<select aria-label="Template" className={selectCls} value={kind} onChange={(e) => pick(e.target.value as LetterKind)}>{(Object.keys(LETTER_KINDS) as LetterKind[]).map((k) => <option key={k} value={k} disabled={k === "insurer" && !w.insurer}>{LETTER_KINDS[k]}{k === "insurer" && !w.insurer ? " (needs permission)" : ""}</option>)}</select></label>
          {kind === "insurer" ? <>{([["company", "Insurer name"], ["contact", "Insurer contact"], ["email", "Insurer email"]] as const).map(([k, l]) => <label key={k} className="block text-xs font-medium">{l}<Input className="mt-1 h-9" type={k === "email" ? "email" : "text"} maxLength={160} value={insurer[k]} onChange={(e) => setInsurer((p) => ({ ...p, [k]: e.target.value }))} /></label>)}</>
            : <p className="rounded-md bg-muted/50 p-2 text-sm"><span className="block text-xs text-muted-foreground">To, set by the shared job</span>{c.contact}, {c.company}<span className="block break-words text-xs">{c.email}</span></p>}
          <label className="block text-xs font-medium">Subject<Input className="mt-1 h-9" maxLength={200} value={text.subject} onChange={(e) => setText((p) => ({ ...p, subject: e.target.value }))} /></label>
          <label className="block text-xs font-medium">Message<Textarea className="mt-1 min-h-56" maxLength={5000} value={text.body} onChange={(e) => setText((p) => ({ ...p, body: e.target.value }))} /></label>
          <Button type="submit" size="sm">Save draft</Button>
        </form></Panel>
        <Panel title="Insurer contact"><p className="flex items-start gap-2 text-sm">{w.insurer ? <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> : <Lock className="mt-0.5 h-4 w-4 shrink-0" />}{w.insurer ? `Contractor recorded ${w.insurer.document}, signed ${w.insurer.signedOn}. Licensed professional: ${w.insurer.professional}, ${w.insurer.license}.` : "Locked until the contractor records the policyholder's signed authorization and the licensed professional responsible."}</p><p className="mt-2 text-xs text-muted-foreground">Demo entries aren't checked. A letter here never submits or negotiates a claim.</p></Panel>
        <Panel title="Saved drafts">{w.letters.length ? <ul className="space-y-2 text-sm">{w.letters.map((l) => <li key={l.id}><p className="font-medium">{l.subject}</p><p className="text-xs text-muted-foreground">{LETTER_KINDS[l.kind]} · to {l.to.company} · not sent</p></li>)}</ul> : <p className="text-sm text-muted-foreground">No drafts saved yet.</p>}</Panel>
      </div>
      <div className="min-w-0 space-y-3">
        <Export printId={printId} onDownload={() => void downloadSample(`${w.id}-letter-SAMPLE.pdf`, brand, text.subject, `To: ${[to.contact, to.company, to.email].filter(Boolean).join(", ") || "[Recipient not entered]"}\nDate: ${today()}\nJob: ${w.id}\n\n${text.body}`)} />
        <Sample id={printId}><article className="mx-auto max-w-3xl rounded-lg border border-border bg-card text-card-foreground shadow-sm">
          <header className="flex flex-wrap items-center gap-4 border-b-4 border-primary px-8 py-6"><BrandMark brand={brand} /><div className="min-w-0"><p className="font-display text-xl font-extrabold">{name}</p><p className="text-xs text-muted-foreground">{brand.profile.contact}</p></div></header>
          <div className="space-y-5 px-8 py-6 text-sm"><div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{to.contact || (kind === "insurer" ? "[Contact not entered]" : "")}</p><p>{to.company || "[Insurer not entered]"}</p><p className="text-xs text-muted-foreground">{to.email}</p></div><p className="text-xs">{today()}<br />Job {w.id}</p></div>
            <p className="font-bold">{text.subject}</p><p className="whitespace-pre-wrap break-words leading-relaxed">{text.body}</p>
            <footer className="border-t border-border pt-4 text-xs text-muted-foreground">{name} · {brand.profile.specialties}. Draft for review, not sent.</footer></div>
        </article></Sample>
      </div>
    </div>
  </div>;
}

/** Contractor-only: the office can't unlock insurer drafts by itself. */
export function InsurerPermissionForm({ ctx, w }: { ctx: OfficeCtx; w: Work }) {
  const [f, setF] = useState({ document: "", signedOn: "", professional: "", license: "" });
  if (w.insurer) return <div className="mt-4 border-t border-border pt-3 text-sm"><p><strong>Insurer contact allowed for this job.</strong> {w.insurer.document}, signed {w.insurer.signedOn}. {w.insurer.professional}, {w.insurer.license}.</p><Button className="mt-2" size="sm" variant="outline" onClick={() => ctx.act({ type: "insurerPermission", id: w.id, value: null }, "Permission withdrawn")}>Withdraw permission</Button></div>;
  return <details className="mt-4 border-t border-border pt-3 text-sm"><summary className="cursor-pointer font-medium">Allow insurer contact for {w.id}</summary>
    <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); ctx.act({ type: "insurerPermission", id: w.id, value: f }, "Permission recorded"); }}>
      {([["document", "Policyholder's signed authorization"], ["signedOn", "Date signed"], ["professional", "Licensed professional responsible"], ["license", "License number and state"]] as const).map(([k, l]) => <label key={k} className="text-xs font-medium">{l}<Input required className="mt-1 h-9" type={k === "signedOn" ? "date" : "text"} maxLength={160} value={f[k]} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))} /></label>)}
      <Button type="submit" size="sm" className="justify-self-start">Record demo permission</Button></form></details>;
}

/** Keeps one local picture address and frees the old one when it is replaced. */
export function useLocalLogo() {
  const [url, setUrl] = useState("");
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return [url, setUrl] as const;
}
