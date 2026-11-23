import { useCallback, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useServerFn } from "@tanstack/react-start";
import { Check, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { saveTracedRoof } from "@/lib/measure.functions";
import { fmtPitch, fmtSqft, fmtSquares, risePer12, riseToDegrees, squares, type LatLng } from "@/lib/roof-math";
import { polygonGroundM2, seedFacetsFromSegments, traceFacetError, traceTotals, type ScanSegment, type TraceFacet } from "@/lib/roof-trace";
import { classifyTracedEdges, traceEdgeInputError, tracedEdgeTotals, TRACE_EDGE_KINDS, type TracedEdge, type TraceEdgeKindInput } from "@/lib/roof-edges";
import { ImagerySourcesPanel, type ImageryReferenceView } from "@/components/app/ImagerySourcesPanel";
import { calibrationError, imageryTraceError, type ImagerySelection, type VisualSourceSnapshot } from "@/lib/roof-imagery";
import { UploadedOrthoCanvas } from "@/components/app/UploadedOrthoCanvas";
import { GOOGLE_TRACING_RIGHTS_MESSAGE } from "@/lib/imagery-rights";
import { Button } from "@/components/ui/button";
import type { Tables } from "@/integrations/supabase/types";

const COLORS = ["#FF783D", "#3B82F6", "#22C55E", "#A855F7", "#EAB308", "#EC4899", "#14B8A6", "#F97316"];

/** Provider-separate multi-structure tracing. Uploaded ortho geometry never shares a Google map or imports Google guides. */
export function RoofTrace({ companyId, leadId, measurement, onSaved, onClose, diagnostics = false }: {
  companyId: string;
  leadId?: string | null | undefined;
  measurement: Tables<"roof_measurements">;
  onSaved: (row: Tables<"roof_measurements">) => void;
  onClose: () => void;
  diagnostics?: boolean;
}) {
  const segments = (Array.isArray(measurement.segments) ? measurement.segments : []) as unknown as ScanSegment[];
  const savedVisual = measurement.visual_source && !Array.isArray(measurement.visual_source) ? measurement.visual_source as unknown as VisualSourceSnapshot : null;
  const [facets, setFacets] = useState<TraceFacet[]>(() => seedFacetsFromSegments(segments).filter((facet) => savedVisual?.provider === "upload" ? facet.source === "hand-traced" : true));
  const [edgeKinds, setEdgeKinds] = useState<Record<string, TraceEdgeKindInput>>(() => {
    const saved = Array.isArray(measurement.trace_edges) ? measurement.trace_edges as unknown as TracedEdge[] : [];
    return Object.fromEntries(saved.filter((edge) => edge.id && edge.kind).map((edge) => [edge.id, edge.kind]));
  });
  const [sel, setSel] = useState(0);
  const [drawing, setDrawing] = useState(false);
  const [structure, setStructure] = useState("Main house");
  const [pending, setPending] = useState<LatLng[]>([]);
  const [saving, setSaving] = useState(false);
  const [imagerySelection, setImagerySelection] = useState<ImagerySelection>(savedVisual ? { provider: savedVisual.provider, referenceId: savedVisual.referenceId, coverageReview: savedVisual.coverageReview, calibration: savedVisual.calibration ?? null } : { provider: "google_maps", coverageReview: "not_reviewed", calibration: null });
  const [imageryReference, setImageryReference] = useState<ImageryReferenceView | null>(null);
  const selectionRef = useRef(imagerySelection);
  selectionRef.current = imagerySelection;
  const saveFn = useServerFn(saveTracedRoof);

  const totals = useMemo(() => traceTotals(facets), [facets]);
  const edges = useMemo(() => classifyTracedEdges(facets, edgeKinds), [facets, edgeKinds]);
  const edgeTotals = useMemo(() => tracedEdgeTotals(edges), [edges]);
  const validation = useMemo(() => traceFacetError(facets) ?? imageryTraceError(imagerySelection, facets) ?? traceEdgeInputError(facets, edgeKinds), [facets, edgeKinds, imagerySelection]);
  const onImagerySelection = useCallback((next: ImagerySelection, reference: ImageryReferenceView | null) => {
    const previous = selectionRef.current;
    if (next.provider === "upload" && (previous.provider !== "upload" || previous.referenceId !== next.referenceId)) {
      const restore = savedVisual?.provider === "upload" && savedVisual.referenceId === next.referenceId;
      setFacets(restore ? seedFacetsFromSegments(segments).filter((facet) => facet.source === "hand-traced") : []);
      setEdgeKinds(restore ? Object.fromEntries((Array.isArray(measurement.trace_edges) ? measurement.trace_edges as unknown as TracedEdge[] : []).filter((edge) => edge.id && edge.kind).map((edge) => [edge.id, edge.kind])) : {});
      setPending([]); setDrawing(false); setSel(0);
    }
    setImagerySelection(next); setImageryReference(reference);
  }, [measurement.id]);
  const structures = [...new Set(facets.filter((facet) => facet.source === "hand-traced").map((facet) => facet.structure ?? "Main house"))];
  const calibratedUpload = imagerySelection.provider === "upload" && imageryReference?.signedUrl && !calibrationError(imagerySelection.calibration);

  const finishFacet = () => {
    if (pending.length < 3) return;
    const previous = [...facets].reverse().find((facet) => facet.source === "hand-traced");
    setFacets((current) => [...current, {
      path: pending, pitchDegrees: previous?.pitchDegrees ?? riseToDegrees(4),
      ...(previous?.uphillAzimuthDegrees !== undefined ? { uphillAzimuthDegrees: previous.uphillAzimuthDegrees } : {}),
      source: "hand-traced", structure: structure.trim() || "Main house", included: true,
    }]);
    setPending([]); setDrawing(false); setSel(facets.length);
  };

  const save = async () => {
    setSaving(true);
    try {
      const row = await saveFn({ data: { companyId, leadRecId: leadId ?? "", sourceId: measurement.id, facets, edgeKinds, diagnostics: diagnostics === true } });
      toast.success(edgeTotals.complete ? "Independent ortho report and classified edges saved · original kept" : "Independent ortho area saved · edge review remains incomplete");
      onSaved(row);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Couldn't save traced report"); }
    finally { setSaving(false); }
  };

  return createPortal(
    <div className="pointer-events-auto fixed inset-0 z-50 flex flex-col bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
        <div>
          <h2 className="font-display text-sm font-bold text-ink">Trace roof on licensed imagery — {measurement.formatted_address ?? measurement.address}</h2>
          <p className="text-xs text-muted-foreground">Separate provider view. No Google tiles or guides are imported. Trace every included structure; drag corners to edit and right-click a corner to remove it.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {drawing ? <>
            <Button size="sm" onClick={finishFacet} disabled={pending.length < 3}><Check className="h-4 w-4" /> Finish facet ({pending.length} corners)</Button>
            <Button size="sm" variant="ghost" onClick={() => { setDrawing(false); setPending([]); }}><X className="h-4 w-4" /> Cancel</Button>
          </> : <>
            <label className="text-sm">Structure <input aria-label="Structure to trace" maxLength={60} value={structure} onChange={(event) => setStructure(event.target.value)} className="h-8 w-44 rounded-md border bg-background px-2" list="roof-structure-names" /></label>
            <datalist id="roof-structure-names"><option value="Main house" /><option value="Guest house / shed" />{structures.map((name) => <option key={name} value={name} />)}</datalist>
            <Button size="sm" variant="outline" onClick={() => setDrawing(true)} disabled={!calibratedUpload || facets.length >= 60}><Plus className="h-4 w-4" /> Trace structure facet</Button>
          </>}
          <Button size="sm" onClick={() => void save()} disabled={saving || !!validation || drawing}><Check className="h-4 w-4" /> {saving ? "Saving…" : "Save as new report"}</Button>
          <Button size="sm" variant="ghost" onClick={onClose}><X className="h-4 w-4" /> Close</Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-3">
        <div className="relative min-h-72 lg:col-span-2">
          {calibratedUpload && imageryReference?.signedUrl && imagerySelection.calibration ? <UploadedOrthoCanvas imageUrl={imageryReference.signedUrl} calibration={imagerySelection.calibration} facets={facets} pending={pending} selected={sel} drawing={drawing}
            onAddPoint={(point) => setPending((current) => [...current, point])} onSelect={setSel}
            onMoveVertex={(facet, vertex, point) => setFacets((current) => current.map((item, index) => index === facet ? { ...item, path: item.path.map((old, vi) => vi === vertex ? point : old) } : item))}
            onRemoveVertex={(facet, vertex) => setFacets((current) => current.map((item, index) => index === facet && item.path.length > 3 ? { ...item, path: item.path.filter((_, vi) => vi !== vertex) } : item))} />
            : <div className="grid h-full place-items-center p-6 text-center text-sm text-muted-foreground"><div className="max-w-xl space-y-3">
              {imagerySelection.provider === "upload" && imageryReference?.signedUrl && <img src={imageryReference.signedUrl} alt="Visual-only uploaded reference" className="mx-auto max-h-72 rounded-md border object-contain" />}
              <p>{imagerySelection.provider === "google_maps" ? GOOGLE_TRACING_RIGHTS_MESSAGE : "Choose a permitted upload and save its complete calibration to enable this separate tracing canvas."}</p>
              <p>Historical measurements are preserved. Uncalibrated uploads remain visual-only.</p>
            </div></div>}
        </div>

        <div className="min-h-0 overflow-y-auto border-t p-3 lg:border-l lg:border-t-0">
          <ImagerySourcesPanel diagnostics={diagnostics === true} companyId={companyId} sourceId={measurement.id} canEdit center={{ lat: measurement.lat, lng: measurement.lng }} onSelectionChange={onImagerySelection} />
          <p className="my-2 text-xs text-muted-foreground">Visual source: <strong>{imagerySelection.provider === "upload" ? "Licensed / user-owned ortho" : "Google Maps · authorization required"}</strong>. The original report stays unchanged; an uploaded-ortho correction imports no Google response, panels, building resource, or guides.</p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <Stat k="Traced roof area" v={`${fmtSqft(totals.sqft)} sq ft`} /><Stat k="Squares (no waste)" v={fmtSquares(squares(totals.sqft))} />
            <Stat k="Footprint" v={`${fmtSqft(totals.groundSqft)} sq ft`} /><Stat k="Average pitch" v={fmtPitch(totals.pitchDegrees)} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Prior report area: {fmtSqft(Number(measurement.sqft ?? 0))} sq ft. Edge totals use classified traced geometry only; {edgeTotals.complete ? "this edge set is fully classified, pending on-site verification." : `${edgeTotals.unclassified} unclassified and ${edgeTotals.needsReview} needing direction/plane review.`}</p>
          {validation && <p role="status" className="mt-2 text-sm text-destructive">{validation}</p>}
          {structures.map((name) => <label key={name} className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" aria-label={`Include ${name}`} checked={facets.some((facet) => (facet.structure ?? "Main house") === name && facet.source === "hand-traced" && facet.included !== false)} onChange={(event) => setFacets((current) => current.map((facet) => (facet.structure ?? "Main house") === name && facet.source === "hand-traced" ? { ...facet, included: event.target.checked } : facet))} />{name}: {fmtSqft(traceTotals(facets.filter((facet) => (facet.structure ?? "Main house") === name).map((facet) => ({ ...facet, included: true }))).sqft)} sq ft</label>)}

          <div className="mt-3 space-y-2">
            {totals.rows.map((row, index) => <div key={index} className={`rounded-md border p-2 text-sm ${index === sel ? "border-primary" : ""}`} onClick={() => setSel(index)}>
              <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 font-semibold"><span className="inline-block h-3 w-3 rounded-sm" style={{ background: COLORS[index % COLORS.length] }} />Facet {index + 1}</span><Button size="icon" variant="ghost" aria-label={`Remove facet ${index + 1}`} className="text-destructive" onClick={(event) => { event.stopPropagation(); setFacets((current) => current.filter((_, item) => item !== index)); setSel(0); }}><Trash2 className="h-4 w-4" /></Button></div>
              <div className="mt-1 grid gap-1 sm:grid-cols-2">
                <label className="text-xs">Structure<input aria-label={`Facet ${index + 1} structure`} maxLength={60} value={row.structure ?? "Main house"} onClick={(event) => event.stopPropagation()} onChange={(event) => setFacets((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, structure: event.target.value } : item))} className="h-7 w-full rounded-md border bg-background px-1" /></label>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" aria-label={`Include facet ${index + 1}`} checked={row.included !== false} onClick={(event) => event.stopPropagation()} onChange={(event) => setFacets((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, included: event.target.checked } : item))} />Include this facet</label>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <label className="flex items-center gap-1">Pitch<input aria-label={`Facet ${index + 1} pitch, rise per 12`} type="number" min={0} max={20} step={1} className="h-7 w-14 rounded-md border border-input bg-background px-1 text-sm" value={Math.round(risePer12(row.pitchDegrees))} onClick={(event) => event.stopPropagation()} onChange={(event) => { const rise = Math.min(20, Math.max(0, Number(event.target.value) || 0)); setFacets((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, pitchDegrees: riseToDegrees(rise) } : item)); }} />/12</label>
                <label className="flex items-center gap-1">Uphill °<input aria-label={`Facet ${index + 1} uphill azimuth`} type="number" min={0} max={359} step={1} placeholder="Needed for 3D" className="h-7 w-24 rounded-md border border-input bg-background px-1 text-sm" value={row.uphillAzimuthDegrees ?? ""} onClick={(event) => event.stopPropagation()} onChange={(event) => setFacets((current) => current.map((item, itemIndex) => {
                  if (itemIndex !== index) return item;
                  if (!event.target.value) { const next = { ...item }; delete next.uphillAzimuthDegrees; return next; }
                  return { ...item, uphillAzimuthDegrees: Number(event.target.value) };
                }))} /></label>
                <span>Footprint {fmtSqft(polygonGroundM2(row.path) * 10.7639)} sq ft</span><span>Slope {fmtSqft(row.areaM2 * 10.7639)} sq ft</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Uphill azimuth: 0° north, 90° east. Required for 3D hip/valley/rake lengths.</p>
            </div>)}
          </div>

          <section className="mt-4 border-t pt-3" aria-label="Classified traced edges">
            <h3 className="font-display text-sm font-bold">Classified traced edges</h3>
            <p className="mt-1 text-xs text-muted-foreground">Shared boundaries count once. Eave/ridge without plane directions use level-edge classification; hips, valleys and rakes require 3D plane geometry.</p>
            <div className="mt-2 space-y-2">{edges.map((edge, index) => <div key={edge.id} className="rounded-md border p-2 text-xs">
              <label className="flex flex-wrap items-center gap-2">Edge {index + 1}<select aria-label={`Edge ${index + 1} classification`} value={edge.kind} onChange={(event) => setEdgeKinds((current) => ({ ...current, [edge.id]: event.target.value as TraceEdgeKindInput }))} className="h-8 rounded-md border bg-background px-1"><option value="unclassified">Choose type</option>{TRACE_EDGE_KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}</select><span>{edge.facetIndexes.map((item) => `F${item + 1}`).join(" + ")}{edge.shared ? " · shared, counted once" : ""}</span></label>
              <p className="mt-1">Ground {edge.groundLengthFt.toFixed(1)} ft · {edge.lengthFt !== null ? `${edge.lengthMethod === "3d-plane" ? "3D" : "level"} ${edge.lengthFt.toFixed(1)} ft` : "Length not reported"}</p>
              {edge.issue && <p className={edge.status === "ready" ? "mt-1 text-muted-foreground" : "mt-1 text-destructive"}>{edge.issue}</p>}
            </div>)}</div>
          </section>
        </div>
      </div>
    </div>, document.body
  );
}

const Stat = ({ k, v }: { k: string; v: string }) => <div className="rounded-md bg-muted p-2"><p className="text-xs text-muted-foreground">{k}</p><p className="font-semibold">{v}</p></div>;
