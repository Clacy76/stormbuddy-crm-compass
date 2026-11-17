import { useEffect, useState } from "react";
import { FileText, Plus, Ruler, Save, Trash2, X } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/lib/company";
import { usd } from "@/lib/demo-data";
import { ESTIMATE_STARTERS, estimateLineTotal, estimateTotals, newEstimateDetails, proposalTransferMatches, type EstimateDetails, type EstimateStarterId, type MeasurementReference } from "@/lib/estimate-builder";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CollapseSection } from "@/components/app/CollapseSection";

export interface EstimateRecord {
  id: string;
  company_id: string;
  lead_rec_id: string;
  job_rec_id: string | null;
  created_by: string;
  title: string;
  status: "draft";
  details: EstimateDetails;
  created_at: string;
  updated_at: string;
}

interface Who { customer: string; address: string; phone?: string; email?: string }

interface Props {
  leadId: string;
  jobId?: string | null;
  who: Who;
  estimate?: EstimateRecord;
  onSaved: (estimate: EstimateRecord) => void;
  onCancel: () => void;
}

interface MeasurementState {
  roofSquares: number | null;
  sidingSquares: number | null;
  refs: MeasurementReference[];
  summaries: string[];
}

const emptyMeasurements: MeasurementState = { roofSquares: null, sidingSquares: null, refs: [], summaries: [] };

/** A real draft estimate editor. It never creates a proposal, contract, invoice or payment while saving. */
export function EstimateBuilder({ leadId, jobId, who, estimate, onSaved, onCancel }: Props) {
  const { active, userId } = useCompany();
  const [d, setD] = useState<EstimateDetails | null>(estimate?.details ?? null);
  const [measurements, setMeasurements] = useState<MeasurementState>(emptyMeasurements);
  const [loadingMeasurements, setLoadingMeasurements] = useState(!estimate);
  const [measurementError, setMeasurementError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (estimate) return;
    let current = true;
    setLoadingMeasurements(true);
    setMeasurementError("");
    const companyId = active.companyId;
    void Promise.all([
      supabase.from("roof_measurements").select("id,squares_waste,provider,created_at").eq("company_id", companyId).eq("lead_rec_id", leadId).eq("status", "done").order("created_at", { ascending: false }).limit(1),
      supabase.from("exterior_measurements").select("id,structure,kind,results,created_at").eq("company_id", companyId).eq("lead_rec_id", leadId).in("kind", ["siding", "wall", "roof_lines"]).order("created_at", { ascending: false }),
    ]).then(([roofResult, exteriorResult]) => {
      if (!current) return;
      const errors = [roofResult.error, exteriorResult.error].filter(Boolean);
      if (errors.length) setMeasurementError(errors.map((error) => error!.message).join(" · "));
      const roof = roofResult.data?.[0];
      const refs: MeasurementReference[] = [];
      const summaries: string[] = [];
      const roofSquares = roof?.squares_waste != null && Number(roof.squares_waste) > 0 ? Number(roof.squares_waste) : null;
      if (roof && roofSquares) {
        refs.push({ id: roof.id, kind: "roof", label: `${roof.provider} roof measurement`, createdAt: roof.created_at, quantity: roofSquares, unit: "sq" });
        summaries.push(`${roof.provider}: ${roofSquares.toFixed(2)} roof squares with saved waste · ${new Date(roof.created_at).toLocaleString()}`);
      }
      const seen = new Set<string>();
      let sidingSquares = 0;
      for (const row of exteriorResult.data ?? []) {
        const key = `${row.structure}|${row.kind}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const results = row.results as { squares?: number; sqft?: number; dripEdge?: number; starter?: number; ridgeCap?: number; valleys?: number };
        if (row.kind === "siding" && Number(results.squares) > 0) {
          sidingSquares += Number(results.squares);
          refs.push({ id: row.id, kind: "siding", label: `${row.structure} siding measurement`, createdAt: row.created_at, quantity: Number(results.squares), unit: "sq" });
          summaries.push(`${row.structure}: ${Number(results.squares).toFixed(2)} siding squares · ${new Date(row.created_at).toLocaleString()}`);
        } else if (row.kind === "wall" && Number(results.sqft) > 0) {
          refs.push({ id: row.id, kind: "wall", label: `${row.structure} wall measurement`, createdAt: row.created_at, quantity: Number(results.sqft), unit: "sq ft" });
          summaries.push(`${row.structure}: ${Math.round(Number(results.sqft))} wall sq ft · ${new Date(row.created_at).toLocaleString()}`);
        } else if (row.kind === "roof_lines") {
          refs.push({ id: row.id, kind: "roof_lines", label: `${row.structure} roof-line measurement`, createdAt: row.created_at });
          summaries.push(`${row.structure}: drip edge ${Math.round(Number(results.dripEdge) || 0)} ft, starter ${Math.round(Number(results.starter) || 0)} ft, ridge ${Math.round(Number(results.ridgeCap) || 0)} ft`);
        }
      }
      setMeasurements({ roofSquares, sidingSquares: sidingSquares > 0 ? sidingSquares : null, refs, summaries });
      setLoadingMeasurements(false);
    });
    return () => { current = false; };
  }, [active.companyId, leadId, estimate]);

  const set = <K extends keyof EstimateDetails>(key: K, value: EstimateDetails[K]) => setD((current) => current ? { ...current, [key]: value } : current);
  const setItem = (index: number, patch: Partial<EstimateDetails["items"][number]>) => setD((current) => current ? { ...current, items: current.items.map((item, i) => i === index ? { ...item, ...patch } : item) } : current);

  const start = (starter: EstimateStarterId) => setD(newEstimateDetails(starter, measurements));

  const save = async () => {
    if (!d || saving) return;
    if (!d.title.trim()) { toast.error("Enter an estimate title."); return; }
    if (!d.items.some((item) => item.desc.trim())) { toast.error("Add at least one described line item."); return; }
    if (!proposalTransferMatches(d)) { toast.error("The estimate totals could not be preserved. Review the line items before saving."); return; }
    setSaving(true);
    const payload = { company_id: active.companyId, lead_rec_id: leadId, job_rec_id: estimate?.job_rec_id ?? jobId ?? null, title: d.title.trim(), status: "draft" as const, details: d as never };
    const result = estimate
      ? await supabase.from("estimates").update(payload).eq("id", estimate.id).select("*").single()
      : await supabase.from("estimates").insert({ ...payload, created_by: userId }).select("*").single();
    setSaving(false);
    if (result.error) { toast.error(`Could not save draft estimate: ${result.error.message}`); return; }
    const saved = { ...result.data, details: result.data.details as unknown as EstimateDetails } as EstimateRecord;
    toast.success("Draft estimate saved");
    onSaved(saved);
  };

  if (!d) return (
    <Card className="space-y-4 p-4">
      <div className="flex items-start justify-between gap-3">
        <div><div className="flex items-center gap-2"><FileText className="h-4 w-4 text-primary" /><h3 className="font-bold">New estimate for {who.customer}</h3></div><p className="mt-1 text-sm text-muted-foreground">{who.address}</p></div>
        <Button size="icon" variant="ghost" onClick={onCancel} aria-label="Cancel estimate"><X className="h-4 w-4" /></Button>
      </div>
      <CollapseSection title="Saved measurements">
        <div className="mt-2 space-y-2 text-sm">
          {loadingMeasurements && <p className="text-muted-foreground">Loading saved roof and exterior measurements…</p>}
          {measurementError && <p className="rounded bg-destructive/10 px-3 py-2 text-destructive">{measurementError}</p>}
          {!loadingMeasurements && !measurements.summaries.length && <p className="text-muted-foreground">No saved measurements for this lead. Replacement quantities stay at zero until you measure or enter verified quantities.</p>}
          {measurements.summaries.map((summary) => <p key={summary} className="rounded border border-border bg-muted/30 px-3 py-2 text-xs">{summary}</p>)}
          <Button variant="outline" size="sm" asChild><Link to="/dashboard/leads/$leadId" params={{ leadId }} search={{ measurements: true }}><Ruler className="h-4 w-4" />Measure within CRM</Link></Button>
        </div>
      </CollapseSection>
      <div><p className="text-sm font-semibold">Choose an estimate scope</p><p className="mt-1 text-xs text-muted-foreground">Saved roof or siding quantities fill supported lines. All quantities and prices remain editable; no price is invented.</p></div>
      <div className="flex flex-wrap gap-2">{ESTIMATE_STARTERS.map((starter) => <Button key={starter.id} variant="outline" onClick={() => start(starter.id)}><Plus className="h-4 w-4" />{starter.name}</Button>)}</div>
    </Card>
  );

  const t = estimateTotals(d);
  return (
    <Card className="space-y-5 p-4">
      <div className="flex items-start justify-between gap-3"><div><h3 className="font-display text-lg font-bold">{estimate ? "Edit draft estimate" : "New draft estimate"}</h3><p className="text-sm text-muted-foreground">{who.customer} · {who.address}{jobId || estimate?.job_rec_id ? ` · Job ${estimate?.job_rec_id ?? jobId}` : ""}</p></div><Button size="icon" variant="ghost" onClick={onCancel} aria-label="Close estimate editor"><X className="h-4 w-4" /></Button></div>
      <CollapseSection title="Estimate details">
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><div><Label htmlFor="estimate-title">Title</Label><Input id="estimate-title" value={d.title} onChange={(event) => set("title", event.target.value)} maxLength={160} /></div><div><Label htmlFor="estimate-notes">Internal scope note</Label><Textarea id="estimate-notes" rows={2} value={d.notes} onChange={(event) => set("notes", event.target.value)} maxLength={4000} /></div></div>
        {d.measurementRefs.length > 0 && <ul className="mt-3 space-y-1 text-xs text-muted-foreground">{d.measurementRefs.map((ref) => <li key={ref.id}>{ref.label}{ref.quantity != null ? ` · ${ref.quantity} ${ref.unit}` : ""} · saved {new Date(ref.createdAt).toLocaleString()}</li>)}</ul>}
      </CollapseSection>
      <CollapseSection title={`Material + labor line items (${d.items.length})`}>
        <div className="mt-3 space-y-3">{d.items.map((item, index) => <div key={index} className="grid grid-cols-2 gap-2 rounded-lg border border-border p-3 md:grid-cols-12 md:items-end">
          <div className="col-span-2 md:col-span-4"><Label>Description</Label><Input aria-label={`Line ${index + 1} description`} value={item.desc} onChange={(event) => setItem(index, { desc: event.target.value })} /></div>
          <div className="md:col-span-1"><Label>Qty</Label><Input aria-label={`Line ${index + 1} quantity`} type="number" min="0" step="any" value={item.qty} onChange={(event) => setItem(index, { qty: Number(event.target.value) })} /></div>
          <div className="md:col-span-1"><Label>Unit</Label><Input aria-label={`Line ${index + 1} unit`} value={item.unit} onChange={(event) => setItem(index, { unit: event.target.value })} /></div>
          <div className="md:col-span-2"><Label>Material / unit</Label><Input aria-label={`Line ${index + 1} material price`} type="number" min="0" step="0.01" value={item.materialPrice} onChange={(event) => setItem(index, { materialPrice: Number(event.target.value) })} /></div>
          <div className="md:col-span-2"><Label>Labor / unit</Label><Input aria-label={`Line ${index + 1} labor price`} type="number" min="0" step="0.01" value={item.laborPrice} onChange={(event) => setItem(index, { laborPrice: Number(event.target.value) })} /></div>
          <div className="flex items-center justify-between gap-2 md:col-span-2"><span className="text-sm font-semibold">{usd(estimateLineTotal(item))}</span><Button size="icon" variant="ghost" onClick={() => set("items", d.items.filter((_, i) => i !== index))} aria-label={`Remove line ${index + 1}`}><Trash2 className="h-4 w-4" /></Button></div>
        </div>)}</div>
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => set("items", [...d.items, { desc: "", qty: 1, unit: "job", materialPrice: 0, laborPrice: 0 }])}><Plus className="h-4 w-4" />Add line</Button>
      </CollapseSection>
      <CollapseSection title="Waste, markup, tax & totals">
        <div className="mt-3 grid gap-3 sm:grid-cols-4"><div><Label>Material waste (%)</Label><Input aria-label="Material waste percent" type="number" min="0" step="0.01" value={d.wastePct} onChange={(event) => set("wastePct", Number(event.target.value))} /></div><div><Label>Markup (%)</Label><Input aria-label="Markup percent" type="number" min="0" step="0.01" value={d.markupPct} onChange={(event) => set("markupPct", Number(event.target.value))} /></div><div><Label>Discount ($)</Label><Input aria-label="Estimate discount" type="number" min="0" step="0.01" value={d.discount} onChange={(event) => set("discount", Number(event.target.value))} /></div><div><Label>Tax (%)</Label><Input aria-label="Estimate tax percent" type="number" min="0" step="0.01" value={d.taxPct} onChange={(event) => set("taxPct", Number(event.target.value))} /></div></div>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-4"><div><dt className="text-muted-foreground">Material</dt><dd className="font-semibold">{usd(t.material)}</dd></div><div><dt className="text-muted-foreground">Labor</dt><dd className="font-semibold">{usd(t.labor)}</dd></div><div><dt className="text-muted-foreground">Waste</dt><dd className="font-semibold">{usd(t.waste)}</dd></div><div><dt className="text-muted-foreground">Markup</dt><dd className="font-semibold">{usd(t.markup)}</dd></div><div><dt className="text-muted-foreground">Subtotal</dt><dd className="font-semibold">{usd(t.subtotal)}</dd></div><div><dt className="text-muted-foreground">Discount</dt><dd className="font-semibold">−{usd(t.discount)}</dd></div><div><dt className="text-muted-foreground">Tax</dt><dd className="font-semibold">{usd(t.tax)}</dd></div><div className="rounded bg-primary/10 p-2"><dt className="text-muted-foreground">Estimate total</dt><dd className="font-display text-lg font-bold">{usd(t.total)}</dd></div></dl>
      </CollapseSection>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4"><Button onClick={save} disabled={saving}><Save className="h-4 w-4" />{saving ? "Saving…" : "Save draft estimate"}</Button><Button variant="outline" onClick={onCancel}>Cancel</Button><p className="text-xs text-muted-foreground">Saving does not create a proposal, contract, invoice or payment.</p></div>
    </Card>
  );
}
