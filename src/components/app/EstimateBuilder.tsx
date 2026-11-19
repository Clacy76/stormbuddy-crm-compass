import { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, CircleAlert, FileText, Plus, Ruler, Save, Trash2, X } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { usd } from "@/lib/demo-data";
import { COST_LABELS, ESTIMATE_STARTERS, estimateChecklist, estimateLineTotal, estimateTotals, newEstimateDetails, normalizeEstimateDetails, proposalTransferMatches, type CostKind, type EstimateDetails, type EstimateStarterId, type MeasurementReference } from "@/lib/estimate-builder";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { newEstimateFromPlan, type PlanEstimateSource } from "@/lib/plan-estimate";

export interface EstimateRecord {
  id: string; company_id: string; lead_rec_id: string; job_rec_id: string | null; created_by: string; title: string;
  status: "draft" | "completed"; details: EstimateDetails; created_at: string; updated_at: string; reviewed_by?: string | null; reviewed_at?: string | null; review_note?: string | null;
}
interface Who { customer: string; address: string; phone?: string; email?: string }
interface Props { leadId: string; jobId?: string | null; who: Who; estimate?: EstimateRecord; planSource?: PlanEstimateSource; onSaved: (estimate: EstimateRecord) => void; onCancel: () => void }
interface MeasurementState { roofSquares: number | null; sidingSquares: number | null; refs: MeasurementReference[]; summaries: string[] }
const emptyMeasurements: MeasurementState = { roofSquares: null, sidingSquares: null, refs: [], summaries: [] };
const costKinds: CostKind[] = ["tearOff", "disposal", "access", "permits", "other"];

/** Guided estimate checklist. Drafts save at any step; completion is an explicit server-validated action. */
export function EstimateBuilder({ leadId, jobId, who, estimate, planSource, onSaved, onCancel }: Props) {
  const { active, userId } = useCompany();
  const [d, setD] = useState<EstimateDetails | null>(estimate ? normalizeEstimateDetails(estimate.details) : null);
  const [measurements, setMeasurements] = useState<MeasurementState>(emptyMeasurements);
  const [photoOptions, setPhotoOptions] = useState<{ id: string; name: string | null }[]>([]);
  const [loadingMeasurements, setLoadingMeasurements] = useState(true);
  const [measurementError, setMeasurementError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reviewed, setReviewed] = useState(false);

  useEffect(() => {
    let current = true;
    setLoadingMeasurements(true); setMeasurementError("");
    const companyId = active.companyId;
    void Promise.all([
      supabase.from("roof_measurements").select("id,squares_waste,provider,created_at").eq("company_id", companyId).eq("lead_rec_id", leadId).eq("status", "done").order("created_at", { ascending: false }).limit(1),
      supabase.from("exterior_measurements").select("id,structure,kind,results,created_at").eq("company_id", companyId).eq("lead_rec_id", leadId).in("kind", ["siding", "wall", "roof_lines"]).order("created_at", { ascending: false }),
      supabase.from("lead_photos").select("id,name").eq("company_id", companyId).eq("lead_rec_id", leadId).order("created_at", { ascending: false }).limit(60),
    ]).then(([roofResult, exteriorResult, photoResult]) => {
      if (!current) return;
      const errors = [roofResult.error, exteriorResult.error, photoResult.error].filter(Boolean);
      if (errors.length) setMeasurementError(errors.map((error) => error!.message).join(" · "));
      const roof = roofResult.data?.[0], refs: MeasurementReference[] = [], summaries: string[] = [];
      const roofSquares = roof?.squares_waste != null && Number(roof.squares_waste) > 0 ? Number(roof.squares_waste) : null;
      if (roof && roofSquares) { refs.push({ id: roof.id, kind: "roof", label: `${roof.provider} roof measurement`, createdAt: roof.created_at, quantity: roofSquares, unit: "sq" }); summaries.push(`${roof.provider}: ${roofSquares.toFixed(2)} roof squares with saved waste · ${new Date(roof.created_at).toLocaleString()}`); }
      const seen = new Set<string>(); let sidingSquares = 0;
      for (const row of exteriorResult.data ?? []) {
        const key = `${row.structure}|${row.kind}`; if (seen.has(key)) continue; seen.add(key);
        const results = row.results as { squares?: number; sqft?: number; dripEdge?: number; starter?: number; ridgeCap?: number; valleys?: number };
        if (row.kind === "siding" && Number(results.squares) > 0) { sidingSquares += Number(results.squares); refs.push({ id: row.id, kind: "siding", label: `${row.structure} siding measurement`, createdAt: row.created_at, quantity: Number(results.squares), unit: "sq" }); summaries.push(`${row.structure}: ${Number(results.squares).toFixed(2)} siding squares · ${new Date(row.created_at).toLocaleString()}`); }
        else if (row.kind === "wall" && Number(results.sqft) > 0) { refs.push({ id: row.id, kind: "wall", label: `${row.structure} wall measurement`, createdAt: row.created_at, quantity: Number(results.sqft), unit: "sq ft" }); summaries.push(`${row.structure}: ${Math.round(Number(results.sqft))} wall sq ft · ${new Date(row.created_at).toLocaleString()}`); }
        else if (row.kind === "roof_lines") { refs.push({ id: row.id, kind: "roof_lines", label: `${row.structure} roof-line measurement`, createdAt: row.created_at }); summaries.push(`${row.structure}: drip edge ${Math.round(Number(results.dripEdge) || 0)} ft, starter ${Math.round(Number(results.starter) || 0)} ft, ridge ${Math.round(Number(results.ridgeCap) || 0)} ft`); }
      }
      setMeasurements({ roofSquares, sidingSquares: sidingSquares > 0 ? sidingSquares : null, refs, summaries });
      setPhotoOptions(photoResult.data ?? []); setLoadingMeasurements(false);
    });
    return () => { current = false; };
  }, [active.companyId, leadId]);

  const set = <K extends keyof EstimateDetails>(key: K, value: EstimateDetails[K]) => { setReviewed(false); setD((current) => current ? { ...current, [key]: value } : current); };
  const setScope = (patch: Partial<EstimateDetails["scope"]>) => set("scope", { ...d!.scope, ...patch });
  const setMeasurement = (patch: Partial<EstimateDetails["measurement"]>) => set("measurement", { ...d!.measurement, ...patch });
  const setItem = (index: number, patch: Partial<EstimateDetails["items"][number]>) => set("items", d!.items.map((item, i) => i === index ? { ...item, ...patch } : item));
  const go = (step: number) => set("currentStep", Math.max(0, Math.min(6, step)));
  const start = (starter: EstimateStarterId) => setD(newEstimateDetails(starter, measurements));

  const persist = async (notify = true): Promise<EstimateRecord | null> => {
    if (!d || saving) return null;
    if (!proposalTransferMatches(d)) { toast.error("The estimate totals could not be preserved. Review line items before saving."); return null; }
    setSaving(true);
    const payload = { company_id: active.companyId, lead_rec_id: leadId, job_rec_id: estimate?.job_rec_id ?? jobId ?? null, title: d.title.trim() || "Untitled estimate", status: "draft" as const, details: d as never };
    const result = estimate ? await supabase.from("estimates").update(payload).eq("id", estimate.id).select("*").single() : await supabase.from("estimates").insert({ ...payload, created_by: userId }).select("*").single();
    setSaving(false);
    if (result.error) { toast.error(`Could not save draft estimate: ${result.error.message}`); return null; }
    const saved = { ...result.data, details: normalizeEstimateDetails(result.data.details as unknown as EstimateDetails) } as EstimateRecord;
    if (notify) toast.success("Draft and checklist progress saved");
    return saved;
  };
  const save = async () => { const saved = await persist(); if (saved) onSaved(saved); };
  const complete = async () => {
    if (!reviewed) { toast.error("Confirm that you reviewed the applicable items, totals and assumptions."); return; }
    const saved = await persist(false); if (!saved) return;
    setSaving(true);
    const result = await supabase.rpc("complete_estimate", { p_estimate: saved.id, p_review_note: "I reviewed all applicable checklist items, quantities, pricing, totals and assumptions." });
    setSaving(false);
    if (result.error) { toast.error(`Estimate is not complete: ${result.error.message}`); return; }
    const completed = { ...result.data, details: normalizeEstimateDetails(result.data.details as unknown as EstimateDetails) } as EstimateRecord;
    toast.success("Estimate completed and ready for an optional proposal"); onSaved(completed);
  };

  if (!d) return (
    <Card className="space-y-4 p-4">
      <div className="flex items-start justify-between gap-3"><div><div className="flex items-center gap-2"><FileText className="h-4 w-4 text-primary" /><h3 className="font-bold">Start a guided estimate for {who.customer}</h3></div><p className="mt-1 text-sm text-muted-foreground">{who.address}</p></div><Button size="icon" variant="ghost" onClick={onCancel} aria-label="Cancel estimate"><X className="h-4 w-4" /></Button></div>
      <p className="text-sm text-muted-foreground">Choose the closest scope. The checklist will show what is required, what is optional, and exactly what remains before completion. You can save and resume at any step.</p>
      {planSource && <div className="rounded-lg border border-primary/40 bg-primary/5 p-4"><p className="font-semibold">Review saved plan quantities</p><p className="mt-1 text-sm">{planSource.title} · immutable Plan Builder revision {planSource.revision} · saved {new Date(planSource.savedAt).toLocaleString()}</p><dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4"><div><dt className="text-muted-foreground">Added area</dt><dd className="font-bold">{planSource.areaSqft} sq ft</dd></div><div><dt className="text-muted-foreground">Proposed walls</dt><dd className="font-bold">{planSource.proposedWallFt} linear ft</dd></div><div><dt className="text-muted-foreground">Doors / windows</dt><dd className="font-bold">{planSource.doors} / {planSource.windows}</dd></div><div><dt className="text-muted-foreground">Garage openings</dt><dd className="font-bold">{planSource.garageOpenings}</dd></div></dl>{planSource.trades?.length ? <div className="mt-3 rounded border border-border bg-background/60 p-2 text-xs"><p className="font-semibold">Draft trade coordination (counts only — no sizing, loads or code approval)</p>{planSource.trades.map((t) => <p key={t.trade}>{t.label} · review {t.status}: {t.counts.map((c) => `${c.qty} ${c.label.toLowerCase()}`).join(", ")}{t.routeCount ? ` · ${t.routeCount} conceptual routes` : ""}</p>)}</div> : null}<p className="mt-3 text-xs text-muted-foreground">Using these quantities starts a new draft only. Prices remain zero and the full guided human review is still required; no existing estimate changes.</p><Button className="mt-3" onClick={() => setD(newEstimateFromPlan(planSource))}><Plus className="h-4 w-4" />Use plan quantities in a new draft</Button></div>}
      <div className="grid gap-2 sm:grid-cols-2">{ESTIMATE_STARTERS.map((starter) => <Button key={starter.id} variant="outline" className="justify-start" onClick={() => start(starter.id)}><Plus className="h-4 w-4" />{starter.name}</Button>)}</div>
    </Card>
  );

  const steps = estimateChecklist(d), current = d.currentStep, step = steps[current]!, t = estimateTotals(d);
  return (
    <Card className="space-y-4 p-3 sm:p-4">
      <div className="flex items-start justify-between gap-3"><div><h3 className="font-display text-lg font-bold">{estimate?.status === "completed" ? "Review completed estimate" : estimate ? "Resume draft estimate" : "New guided estimate"}</h3><p className="text-sm text-muted-foreground">{who.customer} · {who.address}{jobId || estimate?.job_rec_id ? ` · Job ${estimate?.job_rec_id ?? jobId}` : " · No job linked; the lead is enough for a draft"}</p></div><Button size="icon" variant="ghost" onClick={onCancel} aria-label="Close estimate editor"><X className="h-4 w-4" /></Button></div>
      <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Estimate checklist">{steps.map((item, index) => <button key={item.id} type="button" onClick={() => go(index)} className={`min-w-32 rounded-md border px-2 py-2 text-left text-xs ${index === current ? "border-primary bg-primary/10" : "border-border"}`}><span className="flex items-center gap-1 font-semibold">{item.missing.length === 0 ? <Check className="h-3.5 w-3.5 text-primary" /> : <CircleAlert className="h-3.5 w-3.5 text-muted-foreground" />}{index + 1}. {item.label}</span><span className="mt-1 block text-muted-foreground">{item.missing.length === 0 ? "Complete" : `${item.missing.length} missing`}</span></button>)}</div>
      <div className="rounded-lg border border-border p-3 sm:p-4">
        <div className="mb-4"><h4 className="font-semibold">{step.label}</h4><p className="text-xs text-muted-foreground">Step {current + 1} of 7 · Save a draft at any time. Only applicable checks block completion.</p></div>
        {current === 0 && <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="estimate-title">Estimate title *</Label><Input id="estimate-title" value={d.title} onChange={(e) => set("title", e.target.value)} maxLength={160} /></div>
          <div><Label htmlFor="estimate-trade">Trade / scope type *</Label><select id="estimate-trade" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={d.scope.trade} onChange={(e) => setScope({ trade: e.target.value })}><option value="">Choose…</option><option value="roofing">Roofing</option><option value="siding">Siding / exterior walls</option><option value="other">Other / multiple trades</option></select></div>
          <div><Label htmlFor="estimate-project-type">Project type *</Label><select id="estimate-project-type" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={d.scope.projectType} onChange={(e) => setScope({ projectType: e.target.value as EstimateDetails["scope"]["projectType"] })}><option value="retail">Retail / customer pay</option><option value="insurance">Insurance-related</option><option value="other">Other</option></select></div>
          {d.scope.projectType === "insurance" && <><div><Label htmlFor="estimate-claim">Claim reference</Label><Input id="estimate-claim" value={d.scope.claimNo} onChange={(e) => setScope({ claimNo: e.target.value })} placeholder="Only if supplied by the customer" /></div><div><Label htmlFor="estimate-insurance-note">Or explain unavailable reference</Label><Input id="estimate-insurance-note" value={d.scope.insuranceNote} onChange={(e) => setScope({ insuranceNote: e.target.value })} placeholder="No coverage or eligibility is assumed" /></div></>}
          <div className="rounded-md bg-muted/40 p-3 text-sm sm:col-span-2"><strong>Authorized lead data</strong><p>{who.customer} · {who.address}</p>{who.phone && <p>{who.phone}</p>}{who.email && <p>{who.email}</p>}<p className="mt-1 text-xs text-muted-foreground">The server rechecks this lead/job and your access on every save.</p></div>
        </div>}
        {current === 1 && <div className="space-y-3">
          <div className="flex flex-wrap gap-2">{(["saved", "manual", "na"] as const).map((mode) => <Button key={mode} type="button" size="sm" variant={d.measurement.mode === mode ? "default" : "outline"} onClick={() => setMeasurement({ mode, confirmed: false })}>{mode === "saved" ? "Use saved measurements" : mode === "manual" ? "Manual verified entry" : "Measurements N/A"}</Button>)}<Button variant="outline" size="sm" asChild><Link to="/dashboard/leads/$leadId" params={{ leadId }} search={{ measurements: true }}><Ruler className="h-4 w-4" />Measure within CRM</Link></Button></div>
          {loadingMeasurements && <p className="text-sm text-muted-foreground">Loading authorized saved measurements…</p>}{measurementError && <p className="rounded bg-destructive/10 p-2 text-sm text-destructive">{measurementError}</p>}
          {d.measurement.mode === "saved" && <div className="space-y-2">{measurements.summaries.length ? measurements.summaries.map((summary) => <p key={summary} className="rounded border border-border bg-muted/30 p-2 text-xs">{summary}</p>) : <p className="text-sm text-muted-foreground">No saved measurements. Measure in the CRM or choose manual verified entry.</p>}<Button size="sm" variant="outline" onClick={() => set("measurementRefs", measurements.refs)} disabled={!measurements.refs.length}>Attach saved source/date references</Button></div>}
          {d.measurement.mode === "manual" && <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="manual-source">Verified source *</Label><Input id="manual-source" value={d.measurement.source} onChange={(e) => setMeasurement({ source: e.target.value })} placeholder="e.g. On-site tape measure" /></div><div><Label htmlFor="manual-date">Measurement date *</Label><Input id="manual-date" type="date" value={d.measurement.measuredAt} onChange={(e) => setMeasurement({ measuredAt: e.target.value })} /></div><p className="text-xs text-muted-foreground sm:col-span-2">Enter the verified quantities in Materials. The CRM does not infer them from this note.</p></div>}
          {d.measurement.mode === "na" && <div><Label htmlFor="measurement-na">Why measurements are not applicable *</Label><Textarea id="measurement-na" value={d.measurement.naReason} onChange={(e) => setMeasurement({ naReason: e.target.value })} /></div>}
          {d.measurement.mode !== "unset" && <label className="flex items-start gap-2 text-sm"><Checkbox checked={d.measurement.confirmed} onCheckedChange={(checked) => setMeasurement({ confirmed: checked === true })} /><span>I reviewed the quantities for this property. Saved figures retain their source/date; manual figures are my verified entry.</span></label>}
        </div>}
        {current === 2 && <div className="space-y-3">
          <div><Label htmlFor="work-scope">Observed damage or planned work *</Label><Textarea id="work-scope" rows={4} value={d.scope.workScope} onChange={(e) => setScope({ workScope: e.target.value })} placeholder="Describe known work, damage, exclusions and site conditions. Do not infer damage or coverage." /></div>
          <div><Label htmlFor="photo-mode">Photo evidence (optional unless attached/unavailable)</Label><select id="photo-mode" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={d.photos.mode} onChange={(e) => set("photos", { ...d.photos, mode: e.target.value as EstimateDetails["photos"]["mode"] })}><option value="optional">No photo requirement for this scope</option><option value="attached">Attach saved lead photos</option><option value="unavailable">Applicable photos unavailable — explain</option></select></div>
          {d.photos.mode === "attached" && <div className="grid gap-2 sm:grid-cols-2">{photoOptions.length ? photoOptions.map((photo) => <label key={photo.id} className="flex items-center gap-2 rounded border border-border p-2 text-sm"><Checkbox checked={d.photos.ids.includes(photo.id)} onCheckedChange={(checked) => set("photos", { ...d.photos, ids: checked === true ? [...d.photos.ids, photo.id] : d.photos.ids.filter((id) => id !== photo.id) })} />{photo.name || "Lead photo"}</label>) : <p className="text-sm text-muted-foreground">No saved lead photos. Add photos on the lead or choose another option.</p>}</div>}
          {d.photos.mode !== "optional" && <div><Label htmlFor="photo-note">Photo note {d.photos.mode === "unavailable" ? "*" : "(optional)"}</Label><Textarea id="photo-note" value={d.photos.note} onChange={(e) => set("photos", { ...d.photos, note: e.target.value })} /></div>}
          <div><Label htmlFor="estimate-notes">Internal notes (optional)</Label><Textarea id="estimate-notes" value={d.notes} onChange={(e) => set("notes", e.target.value)} maxLength={4000} /></div>
        </div>}
        {current === 3 && <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">Materials *</span><Button size="sm" variant={d.materials.mode === "items" ? "default" : "outline"} onClick={() => set("materials", { ...d.materials, mode: "items" })}>Price materials</Button><Button size="sm" variant={d.materials.mode === "na" ? "default" : "outline"} onClick={() => set("materials", { ...d.materials, mode: "na" })}>Materials N/A</Button></div>
          {d.materials.mode === "na" && <Input aria-label="Material N/A explanation" placeholder="Explain customer-supplied or inapplicable materials" value={d.materials.naReason} onChange={(e) => set("materials", { ...d.materials, naReason: e.target.value })} />}
          <div className="space-y-3">{d.items.map((item, index) => <div key={index} className="grid grid-cols-2 gap-2 rounded-lg border border-border p-3 md:grid-cols-12 md:items-end"><div className="col-span-2 md:col-span-4"><Label>Description / specification</Label><Input aria-label={`Line ${index + 1} description`} value={item.desc} onChange={(e) => setItem(index, { desc: e.target.value })} /></div><div className="md:col-span-1"><Label>Qty</Label><Input aria-label={`Line ${index + 1} quantity`} type="number" min="0" step="any" value={item.qty} onChange={(e) => setItem(index, { qty: Number(e.target.value) })} /></div><div className="md:col-span-1"><Label>Unit</Label><Input aria-label={`Line ${index + 1} unit`} value={item.unit} onChange={(e) => setItem(index, { unit: e.target.value })} /></div><div className="md:col-span-2"><Label>Material / unit</Label><Input aria-label={`Line ${index + 1} material price`} type="number" min="0" step="0.01" value={item.materialPrice} onChange={(e) => setItem(index, { materialPrice: Number(e.target.value) })} /></div><div className="md:col-span-2"><Label>Labor / unit</Label><Input aria-label={`Line ${index + 1} labor price`} type="number" min="0" step="0.01" value={item.laborPrice} onChange={(e) => setItem(index, { laborPrice: Number(e.target.value) })} /></div><div className="flex items-center justify-between gap-2 md:col-span-2"><span className="text-sm font-semibold">{usd(estimateLineTotal(item))}</span><Button size="icon" variant="ghost" onClick={() => set("items", d.items.filter((_, i) => i !== index))} aria-label={`Remove line ${index + 1}`}><Trash2 className="h-4 w-4" /></Button></div></div>)}</div>
          <Button variant="outline" size="sm" onClick={() => set("items", [...d.items, { desc: "", qty: 1, unit: "job", materialPrice: 0, laborPrice: 0 }])}><Plus className="h-4 w-4" />Add line</Button>
          <div className="max-w-xs"><Label htmlFor="waste">Material waste (%) — reviewed allowance</Label><Input id="waste" aria-label="Material waste percent" type="number" min="0" step="0.01" value={d.wastePct} onChange={(e) => set("wastePct", Number(e.target.value))} /></div>
        </div>}
        {current === 4 && <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">Labor *</span><Button size="sm" variant={d.labor.mode === "items" ? "default" : "outline"} onClick={() => set("labor", { ...d.labor, mode: "items" })}>Price labor</Button><Button size="sm" variant={d.labor.mode === "na" ? "default" : "outline"} onClick={() => set("labor", { ...d.labor, mode: "na" })}>Labor N/A</Button></div>
          {d.labor.mode === "na" ? <Input aria-label="Labor N/A explanation" placeholder="Explain why labor is inapplicable" value={d.labor.naReason} onChange={(e) => set("labor", { ...d.labor, naReason: e.target.value })} /> : <p className="text-sm text-muted-foreground">Labor unit prices are edited with each line in Materials. Nothing is filled automatically.</p>}
          <p className="text-sm font-semibold">Applicable cost decisions *</p><p className="text-xs text-muted-foreground">Choose Included or N/A for each. “Included” must name the line or arrangement; N/A does not require a cost.</p>
          {costKinds.map((kind) => <div key={kind} className="grid gap-2 rounded border border-border p-3 sm:grid-cols-[1fr_auto_auto]"><div><p className="text-sm font-medium">{COST_LABELS[kind]}</p>{d.costs[kind].status === "included" && <Input className="mt-2" aria-label={`${COST_LABELS[kind]} inclusion note`} placeholder="Line item or inclusion details" value={d.costs[kind].note} onChange={(e) => set("costs", { ...d.costs, [kind]: { ...d.costs[kind], note: e.target.value } })} />}</div><Button size="sm" variant={d.costs[kind].status === "included" ? "default" : "outline"} onClick={() => set("costs", { ...d.costs, [kind]: { ...d.costs[kind], status: "included" } })}>Included</Button><Button size="sm" variant={d.costs[kind].status === "na" ? "default" : "outline"} onClick={() => set("costs", { ...d.costs, [kind]: { status: "na", note: "" } })}>N/A</Button></div>)}
        </div>}
        {current === 5 && <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-3"><div><Label htmlFor="markup">Markup (%)</Label><Input id="markup" aria-label="Markup percent" type="number" min="0" step="0.01" value={d.markupPct} onChange={(e) => set("markupPct", Number(e.target.value))} /></div><div><Label htmlFor="discount">Discount ($)</Label><Input id="discount" aria-label="Estimate discount" type="number" min="0" step="0.01" value={d.discount} onChange={(e) => set("discount", Number(e.target.value))} /></div><div><Label htmlFor="tax-mode">Tax decision *</Label><select id="tax-mode" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={d.tax.mode} onChange={(e) => set("tax", { ...d.tax, mode: e.target.value as EstimateDetails["tax"]["mode"] })}><option value="unset">Choose…</option><option value="applicable">Applicable tax</option><option value="na">Tax N/A — explain</option></select></div></div>
          {d.tax.mode === "applicable" && <div className="max-w-xs"><Label htmlFor="tax">Applicable tax rate (%)</Label><Input id="tax" aria-label="Estimate tax percent" type="number" min="0" step="0.001" value={d.taxPct} onChange={(e) => set("taxPct", Number(e.target.value))} /></div>}
          {d.tax.mode === "na" && <div><Label htmlFor="tax-note">Why tax is not applicable *</Label><Input id="tax-note" value={d.tax.note} onChange={(e) => set("tax", { ...d.tax, note: e.target.value })} /></div>}
          {t.total === 0 && <div><Label htmlFor="zero-reason">Legitimate zero-total explanation *</Label><Input id="zero-reason" value={d.zeroTotalReason} onChange={(e) => set("zeroTotalReason", e.target.value)} placeholder="Or return to Materials and enter reviewed prices" /></div>}
          <dl className="grid gap-2 text-sm sm:grid-cols-4"><div><dt className="text-muted-foreground">Material</dt><dd className="font-semibold">{usd(t.material)}</dd></div><div><dt className="text-muted-foreground">Labor</dt><dd className="font-semibold">{usd(t.labor)}</dd></div><div><dt className="text-muted-foreground">Waste</dt><dd className="font-semibold">{usd(t.waste)}</dd></div><div><dt className="text-muted-foreground">Markup</dt><dd className="font-semibold">{usd(t.markup)}</dd></div><div><dt className="text-muted-foreground">Subtotal</dt><dd className="font-semibold">{usd(t.subtotal)}</dd></div><div><dt className="text-muted-foreground">Discount</dt><dd className="font-semibold">−{usd(t.discount)}</dd></div><div><dt className="text-muted-foreground">Tax</dt><dd className="font-semibold">{usd(t.tax)}</dd></div><div className="rounded bg-primary/10 p-2"><dt className="text-muted-foreground">Estimate total</dt><dd className="font-display text-lg font-bold">{usd(t.total)}</dd></div></dl>
        </div>}
        {current === 6 && <div className="space-y-4"><div><Label htmlFor="assumptions">Assumptions, exclusions and items to verify *</Label><Textarea id="assumptions" rows={4} value={d.assumptions} onChange={(e) => set("assumptions", e.target.value)} placeholder="State what was reviewed and any remaining site, material, permit, tax or scope assumptions. No warranty or coverage eligibility is implied." /></div>
          {steps.slice(0, 6).map((item, index) => <div key={item.id} className="rounded border border-border p-3"><button type="button" className="font-semibold underline-offset-4 hover:underline" onClick={() => go(index)}>{item.label}: {item.missing.length ? `${item.missing.length} item(s) to resolve` : "Complete"}</button>{item.missing.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{item.missing.map((message) => <li key={message}>{message}</li>)}</ul>}</div>)}
          <div className="rounded bg-muted/40 p-3"><p className="text-sm text-muted-foreground">Reviewed total</p><p className="font-display text-2xl font-bold">{usd(t.total)}</p><p className="text-xs text-muted-foreground">Completion does not create a proposal, signature request, invoice, email or charge.</p></div>
          <label className="flex items-start gap-2 text-sm"><Checkbox checked={reviewed} onCheckedChange={(checked) => setReviewed(checked === true)} /><span>I explicitly reviewed all applicable items, quantities, prices, totals and assumptions. I understand the server will recheck the completed checklist.</span></label>
          <Button onClick={() => void complete()} disabled={saving || !reviewed || steps.some((item) => item.missing.length)}><Check className="h-4 w-4" />{saving ? "Checking…" : "Complete reviewed estimate"}</Button>
        </div>}
      </div>
      {step.missing.length > 0 && current !== 6 && <div className="rounded-md bg-muted/40 p-3 text-sm"><p className="font-semibold">Needed before completion:</p><ul className="mt-1 list-disc pl-5 text-muted-foreground">{step.missing.map((message) => <li key={message}>{message}</li>)}</ul></div>}
      <div className="sticky bottom-2 flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-2 shadow-sm"><Button variant="outline" onClick={() => go(current - 1)} disabled={current === 0}><ChevronLeft className="h-4 w-4" />Back</Button><Button variant="outline" onClick={() => go(current + 1)} disabled={current === 6}>Next<ChevronRight className="h-4 w-4" /></Button><Button onClick={() => void save()} disabled={saving}><Save className="h-4 w-4" />{saving ? "Saving…" : "Save draft & progress"}</Button><Button variant="ghost" onClick={onCancel}>Close</Button></div>
    </Card>
  );
}
