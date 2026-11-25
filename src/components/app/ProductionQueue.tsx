import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CalendarCheck, HardHat, Loader2, Package } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useCompany } from "@/lib/company";
import { getProductionHandoffs, reviewProductionHandoff } from "@/lib/production.functions";
import { reviewBlocker, scheduleChanged, type ProductionHandoff } from "@/lib/production-handoff";
import { usePerms } from "@/lib/dash-role";
import { canManageVendors } from "@/lib/permissions";

export function ProductionQueue({ initialHandoff }: { initialHandoff?: string | undefined }) {
  const { active } = useCompany();
  const canManageCrews = canManageVendors(usePerms());
  const list$ = useServerFn(getProductionHandoffs);
  const review$ = useServerFn(reviewProductionHandoff);
  const [rows, setRows] = useState<ProductionHandoff[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<ProductionHandoff | null>(null);
  const [date, setDate] = useState(""); const [windowText, setWindowText] = useState(""); const [timezone, setTimezone] = useState("");
  const [reconfirmed, setReconfirmed] = useState(false); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false);
  const initialOpened = useRef(false);
  const load = useCallback(async () => {
    try { const result = await list$({ data: { companyId: active.companyId } }); setRows(result.handoffs); setCanReview(result.canReview); if (initialHandoff && !initialOpened.current) { const match = result.handoffs.find((h) => h.id === initialHandoff); if (match) { initialOpened.current = true; openReview(match); } } }
    catch (error) { toast.error(error instanceof Error ? error.message : "Production queue could not be loaded"); }
    finally { setLoaded(true); }
  }, [active.companyId, initialHandoff, list$]);
  useEffect(() => { void load(); }, [load]);
  function openReview(row: ProductionHandoff) { setSelected(row); setDate(row.install_date); setWindowText(row.start_window); setTimezone(row.timezone); setReconfirmed(row.customer_reconfirmed); setNote(row.review_note); }
  const changed = selected ? scheduleChanged(selected, { installDate: date, startWindow: windowText, timezone }) : false;
  const blocker = reviewBlocker(changed, reconfirmed);
  const approve = async () => {
    if (!selected || blocker) return; setBusy(true);
    try { const result = await review$({ data: { handoffId: selected.id, installDate: date, startWindow: windowText, timezone, customerReconfirmed: reconfirmed, note } }); toast.success(result.message); setSelected(null); await load(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Review could not be saved"); }
    finally { setBusy(false); }
  };
  return <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><CalendarCheck className="h-5 w-5" />Production handoff queue <Badge variant="outline">{rows.filter((r) => r.status === "pending_owner").length} pending</Badge></CardTitle><p className="text-xs text-muted-foreground">Customer-agreed sales dates remain pending until manager approval. Approval does not assign a crew or send a supplier order.</p></CardHeader><CardContent className="space-y-3">
    {!loaded ? <p className="text-sm text-muted-foreground">Loading handoffs…</p> : !rows.length ? <p className="text-sm text-muted-foreground">No production handoffs yet. Sales can submit one from a job's lead detail.</p> : rows.map((row) => <div key={row.id} className="rounded-lg border border-border p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{row.customer} · {row.job_rec_id}</p><p className="text-xs text-muted-foreground">{row.address}</p><p className="mt-2">{row.install_date} · {row.start_window} · {row.timezone}</p><p className="mt-1 text-xs text-muted-foreground">Salesperson: {row.salesperson_name}</p></div><Badge variant={row.status === "approved" ? "default" : "outline"}>{row.status === "approved" ? "Owner approved" : "Pending owner confirmation"}</Badge></div>
      {row.notes && <p className="mt-2 text-xs">{row.notes}</p>}
      <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => openReview(row)}>Review</Button><Button asChild size="sm" variant="outline"><Link to="/dashboard/materials" search={{ job: row.job_rec_id }}><Package />Open Material Order</Link></Button><Button asChild size="sm" variant="outline"><Link to="/dashboard/calendar" search={{ new: true, category: "Installation", ...(row.lead_rec_id ? { lead: row.lead_rec_id } : {}) }}><CalendarCheck />Schedule</Link></Button>{canManageCrews && <Button asChild size="sm" variant="outline"><Link to="/dashboard/crews"><HardHat />Build / assign crew</Link></Button>}</div>
    </div>)}
    <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto"><DialogHeader><DialogTitle>Review production handoff</DialogTitle><DialogDescription>{selected?.customer} · {selected?.job_rec_id}. Review documents/checklist context before approving.</DialogDescription></DialogHeader>{selected && <div className="space-y-4">
      <div className="rounded-md bg-muted/40 p-3 text-xs"><p>{selected.job_context.documents.length} document(s): {selected.job_context.documents.map((d) => `${d.title} (${d.status})`).join(", ") || "none"}</p><p className="mt-1">{selected.job_context.checklist.length} checklist item(s): {selected.job_context.checklist.map((d) => `${d.label} (${d.status})`).join(", ") || "none"}</p>{selected.notes && <p className="mt-2">Sales notes: {selected.notes}</p>}</div>
      <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="review-date">Install date</Label><Input id="review-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div><div><Label htmlFor="review-window">Start time / window</Label><Input id="review-window" value={windowText} onChange={(e) => setWindowText(e.target.value)} /></div></div>
      <div><Label htmlFor="review-timezone">Timezone</Label><Input id="review-timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} /></div><div><Label htmlFor="review-note">Review note</Label><Textarea id="review-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} /></div>
      {changed && <label className="flex items-start gap-2 rounded-md border border-primary/40 bg-primary/5 p-3 text-sm"><Checkbox checked={reconfirmed} onCheckedChange={(v) => setReconfirmed(!!v)} />The customer reconfirmed this revised date, time and timezone.</label>}{blocker && <p className="text-sm text-destructive">{blocker}</p>}
      <Button className="w-full" disabled={!canReview || selected.status === "approved" || busy || !!blocker || !date || !windowText.trim()} onClick={() => void approve()}>{busy ? <Loader2 className="animate-spin" /> : <CalendarCheck />}{selected.status === "approved" ? "Already approved" : canReview ? changed ? "Approve reconfirmed schedule" : "Approve customer-agreed schedule" : "Your role cannot approve"}</Button>
    </div>}</DialogContent></Dialog>
  </CardContent></Card>;
}
