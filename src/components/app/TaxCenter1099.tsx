// 1099 Contractor Tax Center — W-9 collection, year-end totals from the
// company books, recipient-copy preview/print and delivery tracking.
// IRS e-filing is intentionally NOT wired: it needs an approved filing provider.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, FileText, Printer, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { money, type Person } from "@/lib/finance-data";
import type { Ledger } from "@/lib/stormy-finance";
import { useCompany } from "@/lib/company";
import {
  FED_CLASSIFICATIONS, W9_STATUSES, contractorPayments, maskTin, needs1099, necThreshold, w9Gaps, yearTotals,
  type ContractorPayment, type W9Status,
} from "@/lib/tax1099";
import { get1099FormData, listContractorTax, recordDelivery, saveW9, setW9Status } from "@/lib/tax1099.functions";

interface TaxRow {
  contractor_key: string; contractor_name: string; legal_name: string; business_name: string;
  address: string; fed_classification: string; tin_type: string; tin_last4: string;
  w9_status: W9Status; electronic_consent: boolean;
  deliveries: { year: number; method: string; at: string }[];
  audit: { at: string; who: string; action: string }[];
}

/** Payments to contractors, pulled from the existing books (expenses,
 *  commissions and accounts payable) — only money actually marked Paid. */
function contractorPayments(): ContractorPayment[] {
  const out: ContractorPayment[] = [];
  for (const e of expenses) {
    if (e.status !== "Paid" || e.category !== "Labor") continue;
    const m = e.description.match(/^Payroll:\s*(.+?)\s*-/);
    if (!m) continue;
    const person = people.find((p) => p.name === m[1]);
    if (!person || person.kind === "Employee") continue;
    out.push({ id: `exp-${e.id}`, payeeKey: person.id, payee: person.name, date: e.date, amount: e.amount, method: "check", job: e.projectId, category: "Labor", source: `Expense ${e.id}` });
  }
  for (const d of repDeals) {
    if (d.status !== "Paid" || !d.paidOn) continue;
    const person = people.find((p) => p.name === d.rep);
    if (!person || person.kind === "Employee") continue;
    out.push({ id: `com-${d.jobId}`, payeeKey: person.id, payee: d.rep, date: d.paidOn, amount: commissionFor(d.contract, person.rate), method: d.jobId === "J-2204" ? "card" : "check", job: d.jobId, category: "Commission", source: `Commission ${d.jobId}` });
  }
  for (const ap of payables) {
    if (ap.status !== "Paid") continue;
    const person = people.find((p) => p.name === ap.vendor);
    if (!person || person.kind === "Employee") continue;
    out.push({ id: `ap-${ap.id}`, payeeKey: person.id, payee: ap.vendor, date: ap.date, amount: ap.amount, method: "ach", job: null, category: "Subcontract", source: `Payable ${ap.id}` });
  }
  return out;
}

const w9Tone: Record<W9Status, string> = {
  Missing: "bg-destructive/10 text-destructive",
  Requested: "bg-warning/20 text-warning-ink",
  Received: "bg-kpi-blue/12 text-kpi-blue",
  Verified: "bg-kpi-green/15 text-kpi-green",
};

const YEARS = [2026, 2025, 2024];

export function TaxCenter1099() {
  const qc = useQueryClient();
  const [year, setYear] = useState(2026);
  const [w9For, setW9For] = useState<Person | null>(null);
  const [preview, setPreview] = useState<{ person: Person; form: { payer: string; legalName: string; businessName: string; address: string; fedClassification: string; tin: string }; total: number } | null>(null);

  const taxQ = useQuery({ queryKey: ["contractor-tax"], queryFn: () => listContractorTax() });
  const rows = useMemo(() => (taxQ.data?.rows ?? []) as TaxRow[], [taxQ.data]);
  const byKey = useMemo(() => new Map(rows.map((r) => [r.contractor_key, r])), [rows]);

  const contractors = useMemo(() => people.filter((p) => p.kind !== "Employee"), []);
  const payments = useMemo(() => contractorPayments(), []);
  const threshold = necThreshold(year);

  const stats = useMemo(() => {
    let missingW9 = 0, reportable = 0, ready = 0, delivered = 0, totalPaid = 0;
    for (const c of contractors) {
      const t = yearTotals(payments, c.id, year);
      totalPaid += t.necTotal + t.kTotal;
      const profile = byKey.get(c.id);
      const gaps = w9Gaps(profile ?? { legal_name: "", address: "", fed_classification: "", tin_last4: "", w9_status: "Missing" });
      if (gaps.length) missingW9++;
      const decision = needs1099(t, profile?.fed_classification ?? "");
      if (decision.required) {
        reportable++;
        if (!gaps.length) ready++;
        if (profile?.deliveries.some((d) => d.year === year)) delivered++;
      }
    }
    return { missingW9, reportable, ready, delivered, totalPaid };
  }, [contractors, payments, byKey, year]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["contractor-tax"] });

  const openPreview = async (person: Person) => {
    try {
      const form = await get1099FormData({ data: { contractorKey: person.id } });
      const total = yearTotals(payments, person.id, year).necTotal;
      setPreview({ person, form, total });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load the form.");
    }
  };

  const markDelivered = async (person: Person, method: "print" | "portal" | "email_notice") => {
    try {
      await recordDelivery({ data: { contractorKey: person.id, contractorName: person.name, year, method } });
      toast.success(`Recorded: ${person.name}'s ${year} form marked delivered (${method === "email_notice" ? "email notice" : method}).`);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not record delivery.");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold">1099 Contractor Tax Center</h3>
          <p className="text-xs text-muted-foreground">W-9s, year-end totals from the company books, and recipient copies. Contractor payments below come from the sample accounting records.</p>
        </div>
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="w-32" aria-label="Tax year"><SelectValue /></SelectTrigger>
          <SelectContent>{YEARS.map((y) => <SelectItem key={y} value={String(y)}>Tax year {y}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Contractors", value: contractors.length, tone: "bg-kpi-blue/12 text-kpi-blue" },
          { label: "W-9s missing", value: stats.missingW9, tone: "bg-destructive/10 text-destructive" },
          { label: `Paid in ${year}`, value: money(stats.totalPaid), tone: "bg-kpi-blue/12 text-kpi-blue" },
          { label: "Need a 1099", value: stats.reportable, tone: "bg-kpi-orange/15 text-kpi-orange" },
          { label: "Ready to issue", value: stats.ready, tone: "bg-kpi-green/15 text-kpi-green" },
          { label: "Delivered", value: stats.delivered, tone: "bg-kpi-purple/12 text-kpi-purple" },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-card p-3 shadow-sm">
            <span className={`grid h-7 w-7 place-items-center rounded-lg text-[10px] font-extrabold ${s.tone}`}><FileText className="h-3.5 w-3.5" /></span>
            <p className="mt-2 text-lg font-extrabold">{s.value}</p>
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        For {year}, Form 1099-NEC is generally required at <strong>${threshold.toLocaleString("en-US")}</strong> or more in reportable payments to a non-employee. Card and third-party-network payments are reported by the processor on Form 1099-K and don't count toward that threshold. Corporations are generally exempt.
      </p>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Contractor</TableHead>
              <TableHead>W-9</TableHead>
              <TableHead>Tax ID</TableHead>
              <TableHead className="text-right">1099-NEC $</TableHead>
              <TableHead className="text-right">1099-K $</TableHead>
              <TableHead>1099 needed?</TableHead>
              <TableHead>Delivered</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {contractors.map((c) => {
              const profile = byKey.get(c.id);
              const t = yearTotals(payments, c.id, year);
              const decision = needs1099(t, profile?.fed_classification ?? "");
              const gaps = w9Gaps(profile ?? { legal_name: "", address: "", fed_classification: "", tin_last4: "", w9_status: "Missing" });
              const delivered = profile?.deliveries.find((d) => d.year === year);
              return (
                <TableRow key={c.id}>
                  <TableCell>
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-[11px] text-muted-foreground">{c.kind}{profile?.business_name ? ` · ${profile.business_name}` : ""}</p>
                  </TableCell>
                  <TableCell>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${w9Tone[profile?.w9_status ?? "Missing"]}`}>{profile?.w9_status ?? "Missing"}</span>
                    {gaps.length > 0 && <p className="mt-1 flex items-center gap-1 text-[10px] text-destructive"><AlertTriangle className="h-3 w-3" />{gaps.join(", ")}</p>}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{maskTin(profile?.tin_last4 ?? "", profile?.tin_type ?? "")}</TableCell>
                  <TableCell className="text-right font-semibold">{money(t.necTotal)}</TableCell>
                  <TableCell className="text-right text-muted-foreground">{money(t.kTotal)}</TableCell>
                  <TableCell>
                    {decision.required
                      ? <Badge variant="default">Yes</Badge>
                      : <span className="text-[11px] text-muted-foreground" title={decision.reason}>No</span>}
                  </TableCell>
                  <TableCell>{delivered ? <span className="flex items-center gap-1 text-[11px] font-semibold text-kpi-green"><Check className="h-3.5 w-3.5" />{delivered.method === "email_notice" ? "Email notice" : delivered.method}</span> : <span className="text-[11px] text-muted-foreground">—</span>}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="outline" onClick={() => setW9For(c)}>W-9</Button>
                      <Button size="sm" variant="outline" disabled={!profile?.tin_last4} title={profile?.tin_last4 ? "Preview recipient copy" : "Save a W-9 first"} onClick={() => void openPreview(c)}><Printer className="h-3.5 w-3.5" /></Button>
                      <Select onValueChange={(v) => void markDelivered(c, v as "print" | "portal" | "email_notice")}>
                        <SelectTrigger className="h-8 w-24 text-xs" aria-label={`Mark ${c.name} delivered`}><Send className="mr-1 h-3 w-3" /><SelectValue placeholder="Deliver" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="print">Printed &amp; mailed</SelectItem>
                          <SelectItem value="portal">Secure portal</SelectItem>
                          <SelectItem value="email_notice">Email notice</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <section className="rounded-xl border border-dashed border-border bg-muted/30 p-4">
        <h4 className="flex items-center gap-2 text-sm font-bold"><ShieldCheck className="h-4 w-4 text-ink-primary" />IRS electronic filing — not connected yet</h4>
        <p className="mt-1 text-xs text-muted-foreground">
          Filing 1099s electronically with the IRS requires an approved filing provider (a paid service). Nothing here files with the IRS: printing or delivering a recipient copy does not mark an IRS filing as done. When you're ready, I'll wire a provider in test mode first, and no live form is ever submitted without your explicit approval.
        </p>
      </section>

      <W9Dialog person={w9For} existing={w9For ? byKey.get(w9For.id) : undefined} onClose={() => setW9For(null)} onSaved={() => { setW9For(null); refresh(); }} />
      <PreviewDialog preview={preview} year={year} onClose={() => setPreview(null)} />
    </div>
  );
}

function W9Dialog({ person, existing, onClose, onSaved }: { person: Person | null; existing: TaxRow | undefined; onClose: () => void; onSaved: () => void }) {
  const [legalName, setLegalName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [address, setAddress] = useState("");
  const [classification, setClassification] = useState("");
  const [tinType, setTinType] = useState<"ssn" | "ein">("ssn");
  const [tin, setTin] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  // Prefill when a different contractor is opened.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  if (person && loadedFor !== person.id) {
    setLoadedFor(person.id);
    setLegalName(existing?.legal_name || person.name);
    setBusinessName(existing?.business_name ?? "");
    setAddress(existing?.address ?? "");
    setClassification(existing?.fed_classification ?? "");
    setTinType((existing?.tin_type as "ssn" | "ein") || "ssn");
    setTin("");
    setConsent(existing?.electronic_consent ?? false);
  }

  const save = async () => {
    if (!person) return;
    setBusy(true);
    try {
      await saveW9({ data: { contractorKey: person.id, contractorName: person.name, legalName, businessName, address, fedClassification: classification, tinType, tin, electronicConsent: consent } });
      toast.success(`W-9 saved for ${person.name}. The tax ID is stored encrypted — only the last four digits show on screens.`);
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the W-9.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!person} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>W-9 · {person?.name}</DialogTitle></DialogHeader>
        <div className="grid gap-3 text-sm">
          <div><Label htmlFor="w9-legal">Legal name</Label><Input id="w9-legal" value={legalName} onChange={(e) => setLegalName(e.target.value)} /></div>
          <div><Label htmlFor="w9-biz">Business name (if different)</Label><Input id="w9-biz" value={businessName} onChange={(e) => setBusinessName(e.target.value)} /></div>
          <div><Label htmlFor="w9-address">Address</Label><Input id="w9-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, city, state, ZIP" /></div>
          <div>
            <Label>Federal tax classification</Label>
            <Select value={classification} onValueChange={setClassification}>
              <SelectTrigger><SelectValue placeholder="Choose…" /></SelectTrigger>
              <SelectContent>{FED_CLASSIFICATIONS.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Tax ID type</Label>
              <Select value={tinType} onValueChange={(v) => setTinType(v as "ssn" | "ein")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="ssn">SSN</SelectItem><SelectItem value="ein">EIN</SelectItem></SelectContent>
              </Select>
            </div>
            <div><Label htmlFor="w9-tin">Tax ID (stored encrypted)</Label><Input id="w9-tin" value={tin} onChange={(e) => setTin(e.target.value)} placeholder={tinType === "ein" ? "12-3456789" : "123-45-6789"} /></div>
          </div>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />Contractor agreed to receive their 1099 electronically</label>
          {existing && (
            <div className="flex items-center gap-2">
              <Label className="text-xs">W-9 status</Label>
              <Select value={existing.w9_status} onValueChange={(v) => void setW9Status({ data: { contractorKey: person!.id, contractorName: person!.name, status: v as W9Status } }).then(onSaved)}>
                <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{W9_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <p className="rounded-md bg-muted/60 px-2 py-1.5 text-[11px] text-muted-foreground">Use test data only — never enter a real person's Social Security number while we're testing.</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button disabled={busy || !legalName || !classification || !tin} onClick={() => void save()}>{busy ? "Saving…" : "Save W-9"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PreviewDialog({ preview, year, onClose }: { preview: { person: Person; form: { payer: string; legalName: string; businessName: string; address: string; fedClassification: string; tin: string }; total: number } | null; year: number; onClose: () => void }) {
  if (!preview) return null;
  const { form, total } = preview;
  const classification = FED_CLASSIFICATIONS.find((c) => c.id === form.fedClassification)?.label ?? form.fedClassification;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Form 1099-NEC · {year} · recipient copy</DialogTitle></DialogHeader>
        <div id="tax-print" className="rounded-lg border border-border bg-card p-6 text-sm">
          <div className="flex items-start justify-between border-b border-border pb-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Form 1099-NEC · Nonemployee Compensation · Copy B for recipient</p>
              <p className="mt-1 text-lg font-extrabold">{form.payer}</p>
            </div>
            <p className="text-right text-xs text-muted-foreground">Tax year {year}</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="rounded-md border border-border p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Recipient</p>
              <p className="font-semibold">{form.legalName}</p>
              {form.businessName && <p className="text-xs">{form.businessName}</p>}
              <p className="text-xs text-muted-foreground">{form.address}</p>
              <p className="mt-1 text-xs">{classification}</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Recipient's taxpayer ID</p>
              <p className="font-mono font-semibold">{form.tin || "—"}</p>
            </div>
          </div>
          <div className="mt-4 rounded-md border border-border p-3">
            <p className="text-[10px] font-bold uppercase text-muted-foreground">Box 1 · Nonemployee compensation</p>
            <p className="text-2xl font-extrabold">{money(total)}</p>
          </div>
          <p className="mt-4 rounded-md bg-warning/15 px-3 py-2 text-[11px] font-semibold text-warning-ink">
            This is a recipient copy for the contractor's records. It is not the official scannable IRS form — do not mail this printout to the IRS. Federal filing requires the official form or an approved e-file provider.
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={() => window.print()}><Printer className="mr-1 h-4 w-4" />Print recipient copy</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
