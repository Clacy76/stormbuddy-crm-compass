import { useEffect, useRef, useState } from "react";
import { CalendarCheck, ClipboardCheck, FileText, Loader2, Package } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { useCompany } from "@/lib/company";
import { getProductionHandoffs, submitProductionHandoff } from "@/lib/production.functions";
import type { HandoffContext, ProductionHandoff } from "@/lib/production-handoff";

export function ProductionHandoffDialog({ jobId, leadId, customer, context }: { jobId: string; leadId: string; customer: string; context: HandoffContext }) {
  const { active } = useCompany();
  const list$ = useServerFn(getProductionHandoffs);
  const submit$ = useServerFn(submitProductionHandoff);
  const [open, setOpen] = useState(false);
  const [existing, setExisting] = useState<ProductionHandoff | null>(null);
  const [installDate, setInstallDate] = useState("");
  const [startWindow, setStartWindow] = useState("8:00–10:00 AM");
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Chicago");
  const [notes, setNotes] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const requestId = useRef(crypto.randomUUID());

  useEffect(() => {
    void list$({ data: { companyId: active.companyId } }).then((result) => setExisting(result.handoffs.find((h) => h.job_rec_id === jobId) ?? null)).catch(() => setExisting(null));
  }, [active.companyId, jobId, list$, open]);

  const submit = async () => {
    if (!installDate || !startWindow.trim() || !agreed) return;
    setBusy(true);
    try {
      const result = await submit$({ data: { companyId: active.companyId, jobId, leadId, requestId: requestId.current, installDate, startWindow, timezone, customerAgreed: true, notes, context } });
      setExisting(result.handoff); setOpen(false); toast.success(result.message);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Production handoff could not be saved"); }
    finally { setBusy(false); }
  };

  return <>
    <Button size="sm" onClick={() => { if (existing) setInstallDate(existing.install_date); setOpen(true); }}><CalendarCheck className="h-4 w-4" />{existing ? "Production handoff" : "Ready for Production"}</Button>
    {existing && <Badge variant={existing.status === "approved" ? "default" : "outline"}>{existing.status === "approved" ? "Production approved" : "Pending owner review"}</Badge>}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{existing ? "Production handoff status" : "Ready for Production"}</DialogTitle><DialogDescription>{customer} · Job {jobId}. The customer-agreed schedule stays pending until an owner or authorized production manager approves it.</DialogDescription></DialogHeader>
        {existing ? <div className="space-y-4 text-sm">
          <div className="rounded-lg border border-border bg-muted/30 p-4"><Badge>{existing.status === "approved" ? "Approved" : "Pending owner review"}</Badge><p className="mt-3 font-semibold">{existing.install_date} · {existing.start_window} · {existing.timezone}</p><p className="mt-1 text-muted-foreground">Submitted by {existing.salesperson_name}. No crew has been automatically assigned.</p>{existing.review_note && <p className="mt-2">Review note: {existing.review_note}</p>}</div>
          <Context context={existing.job_context} />
          <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/dashboard/production">Open production queue</Link></Button><Button asChild variant="outline"><Link to="/dashboard/materials" search={{ job: existing.job_rec_id }}><Package className="h-4 w-4" />Open Material Order</Link></Button></div>
        </div> : <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="handoff-date">Customer-agreed install date</Label><Input id="handoff-date" type="date" required value={installDate} onChange={(e) => setInstallDate(e.target.value)} /></div><div><Label htmlFor="handoff-window">Start time / window</Label><Input id="handoff-window" required maxLength={80} value={startWindow} onChange={(e) => setStartWindow(e.target.value)} placeholder="e.g. 8:00–10:00 AM" /></div></div>
          <div><Label htmlFor="handoff-timezone">Timezone</Label><Input id="handoff-timezone" required value={timezone} onChange={(e) => setTimezone(e.target.value)} /><p className="mt-1 text-xs text-muted-foreground">Use an IANA timezone such as America/Chicago.</p></div>
          <div><Label htmlFor="handoff-notes">Production notes</Label><Textarea id="handoff-notes" rows={3} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Access, customer requests, delivery concerns, installation notes…" /></div>
          <Context context={context} />
          <label className="flex items-start gap-3 rounded-md border border-primary/40 bg-primary/5 p-3 text-sm"><Checkbox checked={agreed} onCheckedChange={(value) => setAgreed(!!value)} /><span>I confirm the customer explicitly agreed to this install date and start time/window. I understand this does not assign a crew or order materials.</span></label>
          <Button type="submit" className="w-full" disabled={busy || !installDate || !startWindow.trim() || !agreed}>{busy ? <Loader2 className="animate-spin" /> : <CalendarCheck />}Save for production review</Button>
        </form>}
      </DialogContent>
    </Dialog>
  </>;
}

function Context({ context }: { context: HandoffContext }) {
  return <div className="grid gap-3 rounded-lg border border-border p-3 text-sm sm:grid-cols-2"><div><p className="flex items-center gap-2 font-semibold"><FileText className="h-4 w-4" />Job documents</p>{context.documents.length ? <ul className="mt-2 space-y-1 text-xs text-muted-foreground">{context.documents.map((doc, i) => <li key={`${doc.title}-${i}`}>{doc.title} · {doc.status}</li>)}</ul> : <p className="mt-2 text-xs text-muted-foreground">No linked document context.</p>}</div><div><p className="flex items-center gap-2 font-semibold"><ClipboardCheck className="h-4 w-4" />Readiness checklist</p>{context.checklist.length ? <ul className="mt-2 space-y-1 text-xs text-muted-foreground">{context.checklist.map((item, i) => <li key={`${item.label}-${i}`}>{item.label} · {item.status}</li>)}</ul> : <p className="mt-2 text-xs text-muted-foreground">No checklist context.</p>}</div></div>;
}
