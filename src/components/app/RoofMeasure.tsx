import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, ImagePlus, Map, Maximize2, Minimize2, Move, Plus, RotateCcw, RotateCw, ZoomIn, ZoomOut, Scan, Printer, Ruler, Download, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { saveExteriorMeasurement } from "@/lib/exterior.functions";
import { measureRoof, saveAdjustedRoof, setRoofBuildingMatch, IMG_H, IMG_W, IMG_ZOOM } from "@/lib/measure.functions";
import { createUploadedRoofWorkspace, getImageryAccess } from "@/lib/roof-imagery.functions";
import { GOOGLE_SOLAR_USE_REVIEW_MESSAGE, type ImageryRights } from "@/lib/imagery-rights";
import { avgPitchDegrees, boxGroundM2, fmtPitch, fmtSqft, fmtSquares, planeTotals, risePer12, riseToDegrees, squares, squaresWithWaste, sqftFromM2 } from "@/lib/roof-math";
import { Button } from "@/components/ui/button";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import { normalizeBoxRotation, rotateBoxPoint, singleAdjustmentBox } from "@/lib/roof-adjustment";
import { RoofTrace } from "@/components/app/RoofTrace";
import { roofQuantities } from "@/lib/roof-quantities";
import { LINEAR_FIELDS, linearByStructure, type SavedRoofLinesRow } from "@/lib/roof-linear";
import type { TracedEdge, TraceEdgeTotals } from "@/lib/roof-edges";
import { Card } from "@/components/ui/card";
import { CollapseSection } from "@/components/app/CollapseSection";
import { ImagerySourcesPanel } from "@/components/app/ImagerySourcesPanel";
import { getPlatformRole } from "@/lib/platform-admin.functions";
import { canManagePlatform } from "@/lib/platform-admin";
import { GooglePropertyPictures } from "@/components/app/GooglePropertyPictures";
import { measurementDisplayCenter } from "@/lib/google-property-imagery";
import type { VisualSourceSnapshot } from "@/lib/roof-imagery";
import { panelCorners, solarLayout } from "@/lib/solar-layout";
import type { Tables } from "@/integrations/supabase/types";

type M = Tables<"roof_measurements">;
type Plane = { path?: { lat: number; lng: number }[]; source?: string; structure?: string; included?: boolean; uphillAzimuthDegrees?: number; rotationDegrees?: number; pitchDegrees: number; azimuthDegrees: number; areaM2: number; groundAreaM2: number; sw: { lat: number; lng: number }; ne: { lat: number; lng: number }; base?: { pitchDegrees: number; areaM2: number; groundAreaM2: number; sw: { lat: number; lng: number }; ne: { lat: number; lng: number } } };
const WASTES = [0, 5, 10, 15, 20];
const COLORS = ["#FF783D", "#3B82F6", "#22C55E", "#A855F7", "#EAB308", "#EC4899", "#14B8A6", "#F97316"];
const NA = "Not available";

/** Web-Mercator pixel position inside the static satellite image centered on (cLat,cLng). */
function px(lat: number, lng: number, cLat: number, cLng: number) {
  const world = 256 * 2 ** IMG_ZOOM;
  const X = (l: number) => ((l + 180) / 360) * world;
  const Y = (a: number) => { const s = Math.sin((a * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world; };
  return { x: X(lng) - X(cLng) + IMG_W / 2, y: Y(lat) - Y(cLat) + IMG_H / 2 };
}

/** Inverse of px(): viewBox pixel → lat/lng. */
function ll(x: number, y: number, cLat: number, cLng: number) {
  const world = 256 * 2 ** IMG_ZOOM;
  const X = (l: number) => ((l + 180) / 360) * world;
  const Y = (a: number) => { const s = Math.sin((a * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world; };
  const wx = x + X(cLng) - IMG_W / 2;
  const wy = y + Y(cLat) - IMG_H / 2;
  return { lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * wy) / world))) * 180) / Math.PI, lng: (wx / world) * 360 - 180 };
}
const compass = (az: number) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(((az % 360) + 360) % 360 / 45) % 8];

export function RoofMeasure({ companyId, leadId, address, canEdit, focusReport = false, measureSignal = 0, onTraceOpen }: { companyId: string; leadId?: string | null; address: string; canEdit: boolean; focusReport?: boolean; measureSignal?: number; onTraceOpen?: () => void }) {
  const quick = !leadId;
  const [list, setList] = useState<M[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [waste, setWaste] = useState(10);
  const [access, setAccess] = useState<(ImageryRights & { sandbox: boolean }) | null>(null);
  const [editing, setEditing] = useState(false);
  const [tracing, setTracing] = useState(false);
  const [draft, setDraft] = useState<Plane[]>([]);
  const [saving, setSaving] = useState(false);
  const [reviewingBuilding, setReviewingBuilding] = useState(false);
  const [drag, setDrag] = useState<{ i: number; corner: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [solarN, setSolarN] = useState(0);
  const [showSolar, setShowSolar] = useState(true);
  useEffect(() => {
    const on = (e: Event) => { const n = (e as CustomEvent<number>).detail; if (Number.isFinite(n)) setSolarN(n); };
    window.addEventListener("solar-panel-count", on);
    return () => window.removeEventListener("solar-panel-count", on);
  }, []);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => { if (focusReport) setOpen(true); }, [focusReport, leadId]);
  const run = useServerFn(measureRoof);
  const saveAdj = useServerFn(saveAdjustedRoof);
  const reviewBuilding = useServerFn(setRoofBuildingMatch);
  const accessFn = useServerFn(getImageryAccess);
  const createOrtho = useServerFn(createUploadedRoofWorkspace);
  useEffect(() => { void accessFn({ data: { companyId } }).then(setAccess).catch(() => setAccess(null)); }, [companyId, accessFn]);
  const { data: platformRole } = useQuery({ queryKey: ["platform-role"], queryFn: () => getPlatformRole(), staleTime: 30000 });
  const platformSuperAdmin = canManagePlatform(platformRole);
  useEffect(() => {
    let alive = true;
    setList([]); setError(null);
    const q = supabase.from("roof_measurements").select("*").eq("company_id", companyId).order("created_at", { ascending: false });
    (quick ? q.is("lead_rec_id", null) : q.eq("lead_rec_id", leadId)).then(({ data, error: loadError }) => {
      if (!alive) return;
      if (loadError) setError(`Saved measurements could not be loaded: ${loadError.message}`);
      else { setList(data ?? []); setError(null); }
    });
    return () => { alive = false; };
  }, [companyId, leadId, quick]);
  const [lineRows, setLineRows] = useState<SavedRoofLinesRow[]>([]);
  const [lineStyles, setLineStyles] = useState<Record<string, "gable" | "hip">>({});
  const [savingLines, setSavingLines] = useState<string | null>(null);
  const saveLines = useServerFn(saveExteriorMeasurement);
  useEffect(() => {
    if (quick) return;
    const load = () => { supabase.from("exterior_measurements").select("id,structure,kind,created_at,roof_measurement_id,inputs,results").eq("company_id", companyId).eq("lead_rec_id", leadId!).eq("kind", "roof_lines").then(({ data }) => setLineRows((data ?? []) as SavedRoofLinesRow[])); };
    load();
    window.addEventListener("exterior-measurements-changed", load);
    return () => window.removeEventListener("exterior-measurements-changed", load);
  }, [companyId, leadId, quick]);
  const m = list.find((x) => x.id === sel) ?? (quick ? null : list[0]);
  useEffect(() => { setWaste(Number(m?.waste_pct ?? 10)); }, [m?.id]);
  useEffect(() => {
    if (!full) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [full]);

  const planes = (Array.isArray(m?.segments) ? m.segments : []) as unknown as Plane[];
  const sqft = Number(m?.sqft ?? 0);
  const ok = m?.status === "done";
  const dt = editing && draft.length ? planeTotals(draft) : null;
  const shownSqft = dt ? dt.sqft : sqft;
  const qty = roofQuantities(shownSqft, waste);
  const traced = planes.some((p) => p.path);
  const linear = ok && m && !quick ? linearByStructure(lineRows, planes as never, m.ground_sqft ? Number(m.ground_sqft) : null, m.pitch_degrees ? Number(m.pitch_degrees) : null, m.id, lineStyles) : [];
  const scopeRows = traced ? [...new Set(planes.filter((p) => p.source === "hand-traced").map((p) => p.structure ?? "Main house"))].map((s) => ({ name: s, area: planes.filter((p) => (p.structure ?? "Main house") === s && p.source === "hand-traced" && p.included !== false).reduce((n, p) => n + sqftFromM2(p.areaM2), 0) })) : [];
  const tracedEdges = (Array.isArray(m?.trace_edges) ? m.trace_edges : []) as unknown as TracedEdge[];
  const edgeSummary = (m?.trace_edge_totals && !Array.isArray(m.trace_edge_totals) ? m.trace_edge_totals : null) as unknown as TraceEdgeTotals | null;
  const sourceCenter = (m?.source_building_center && !Array.isArray(m.source_building_center) ? m.source_building_center : null) as { lat?: number; lng?: number } | null;
  const traceMetadata = (m?.trace_metadata && !Array.isArray(m.trace_metadata) ? m.trace_metadata : null) as { tracingImageryNote?: string } | null;
  const visualSource = (m?.visual_source && !Array.isArray(m.visual_source) ? m.visual_source : null) as VisualSourceSnapshot | null;
  const independentVisualSource = visualSource?.provider === "upload" || m?.provider === "Uploaded ortho workspace";
  const viewCenter = measurementDisplayCenter(
    typeof m?.lat === "number" && typeof m?.lng === "number" ? { lat: m.lat, lng: m.lng } : null,
    sourceCenter,
    !independentVisualSource,
  );

  // Corner dragging: convert pointer position to lat/lng and move the active corner.
  useEffect(() => {
    if (!drag || !viewCenter) return;
    const cLat = viewCenter.lat, cLng = viewCenter.lng;
    const move = (e: PointerEvent) => {
      const svg = svgRef.current; if (!svg) return;
      const matrix = svg.getScreenCTM(); if (!matrix) return;
      const screenPoint = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
      const EPS = 0.00002;
      setDraft((d) => d.map((pl, idx) => {
        if (idx !== drag.i) return pl;
        const a = px(pl.ne.lat, pl.sw.lng, cLat, cLng), b = px(pl.sw.lat, pl.ne.lng, cLat, cLng);
        const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (drag.corner === -1) return { ...pl, rotationDegrees: normalizeBoxRotation(Math.atan2(screenPoint.y - center.y, screenPoint.x - center.x) * 180 / Math.PI + 90) };
        const local = rotateBoxPoint(screenPoint, center, -(pl.rotationDegrees ?? 0));
        const p = ll(local.x, local.y, cLat, cLng);
        const sw = { ...pl.sw }, ne = { ...pl.ne };
        if (drag.corner === 0) { ne.lat = Math.max(p.lat, sw.lat + EPS); sw.lng = Math.min(p.lng, ne.lng - EPS); }
        else if (drag.corner === 1) { ne.lat = Math.max(p.lat, sw.lat + EPS); ne.lng = Math.max(p.lng, sw.lng + EPS); }
        else if (drag.corner === 2) { sw.lat = Math.min(p.lat, ne.lat - EPS); ne.lng = Math.max(p.lng, sw.lng + EPS); }
        else { sw.lat = Math.min(p.lat, ne.lat - EPS); sw.lng = Math.min(p.lng, ne.lng - EPS); }
        return { ...pl, sw, ne };
      }));
    };
    const up = () => setDrag(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [drag, viewCenter?.lat, viewCenter?.lng]);

  const goRef = useRef<() => void>(() => {});
  // Auto-measure when the parent signals an address was picked from suggestions.
  useEffect(() => { if (measureSignal > 0) goRef.current(); }, [measureSignal]);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await run({ data: { companyId, leadRecId: leadId ?? "", address } });
      setList((p) => [r, ...p.filter((x) => x.id !== r.id)]); setSel(r.id); setEditing(false);
      r.status === "done" ? toast.success("Roof measured · earlier reports kept in history") : toast.message(r.message ?? "No roof data");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Measurement failed";
      setError(message);
      toast.error(message);
    } finally { setBusy(false); }
  };
  goRef.current = () => { if (address && canEdit && !busy) void go(); };
  const openTrace = () => { onTraceOpen?.(); setTracing(true); };
  const startOrtho = async () => {
    setBusy(true);
    try {
      const row = await createOrtho({ data: { companyId, leadRecId: leadId ?? "", address, diagnostics: true } });
      setList((current) => [row, ...current.filter((item) => item.id !== row.id)]); setSel(row.id); setEditing(false); openTrace();
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Couldn't start the ortho workspace"); }
    finally { setBusy(false); }
  };
  const setBuildingStatus = async (status: "unverified" | "confirmed" | "rejected") => {
    if (!m) return;
    setReviewingBuilding(true);
    try {
      const updated = await reviewBuilding({ data: { companyId, measurementId: m.id, status, diagnostics: true } });
      setList((current) => current.map((row) => row.id === updated.id ? updated : row));
      toast.success(status === "confirmed" ? "Building match confirmed · source geometry unchanged" : status === "rejected" ? "Building marked as not matching" : "Building returned to unverified");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't review building match"); }
    finally { setReviewingBuilding(false); }
  };
  const print = () => {
    const el = document.getElementById("roof-report"); if (!el) return;
    el.classList.add("printing"); const done = () => { el.classList.remove("printing"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); window.print();
  };

  const startEdit = () => { setDraft(m?.provider === "Hand-adjusted from Google Solar API scan" ? planes : singleAdjustmentBox(planes)); setEditing(true); };
  const addBox = () => {
    if (!viewCenter) return;
    const cLat = viewCenter.lat, cLng = viewCenter.lng;
    setDraft((d) => [...d, {
      pitchDegrees: d.length ? avgPitchDegrees(d.map((p) => ({ pitchDegrees: p.pitchDegrees, areaM2: Math.max(1, boxGroundM2(p.sw, p.ne)) }))) : 26.565,
      azimuthDegrees: 0, areaM2: 0, groundAreaM2: 0,
      sw: { lat: cLat - 0.00006, lng: cLng - 0.00008 }, ne: { lat: cLat + 0.00006, lng: cLng + 0.00008 },
    }]);
  };
  const saveAdjustment = async () => {
    if (!m) return;
    setSaving(true);
    try {
      const r = await saveAdj({ data: { companyId, leadRecId: leadId ?? "", sourceId: m.id, planes: draft.map((p) => ({ rotationDegrees: p.rotationDegrees ?? 0, pitchDegrees: p.pitchDegrees, azimuthDegrees: p.azimuthDegrees, sw: p.sw, ne: p.ne, ...(p.base ? { base: p.base } : {}) })) } });
      setList((p) => [r, ...p]); setSel(r.id); setEditing(false);
      toast.success("Adjusted report saved · original scan kept in history");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save adjustment"); }
    finally { setSaving(false); }
  };

  const shown = editing ? draft : planes;
  const layout = m ? solarLayout(m.solar) : null;

  const report = ok && m && (
    <div id="roof-report" className={full ? "fixed inset-0 z-50 overflow-y-auto bg-background p-4 sm:p-8" : "mt-4 space-y-4 border-t pt-4"}>
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">StormBuddy · Roof Measurement Report</p>
            <h3 className="font-display text-xl font-bold text-ink">{m.formatted_address ?? m.address}</h3>
            <p className="text-xs text-muted-foreground">Report {m.id.slice(0, 8).toUpperCase()} · measured {new Date(m.created_at).toLocaleString()} · imagery {m.imagery_date ?? NA}{m.imagery_quality ? ` (${m.imagery_quality.toLowerCase()} quality)` : ""}</p>
            {m.message && <p className="text-xs text-muted-foreground">{m.message}</p>}
            {platformSuperAdmin && <p className="text-xs text-muted-foreground">{traced ? "Building scope: included manually labeled structures below." : "Building scope: one Google closest-building result; main-house identity and detached-roof coverage unverified. No automatic guest-house/shed discovery."}</p>}
          </div>
          <div className="no-print flex flex-wrap gap-2">
            {canEdit && access?.googleAdjustments && planes.length > 0 && !editing && <Button size="sm" variant="outline" onClick={startEdit}><Move className="h-4 w-4" /> Adjust boxes</Button>}
            {platformSuperAdmin && canEdit && (planes.length > 0 || m.provider === "Uploaded ortho workspace") && !editing && <Button size="sm" variant="outline" onClick={openTrace}><Map className="h-4 w-4" /> Trace on licensed imagery</Button>}
            {editing && <>
              <Button size="sm" variant="outline" onClick={addBox} disabled={draft.length >= 60 || saving}><Plus className="h-4 w-4" /> Add box</Button>
              <Button size="sm" onClick={saveAdjustment} disabled={saving || draft.length === 0}><Check className="h-4 w-4" /> {saving ? "Saving…" : "Save as new report"}</Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}><X className="h-4 w-4" /> Cancel</Button>
            </>}
            <Button size="sm" variant="outline" onClick={() => setFull((f) => !f)}>{full ? <><Minimize2 className="h-4 w-4" /> Exit full screen</> : <><Maximize2 className="h-4 w-4" /> Full screen</>}</Button>
            <Button size="sm" variant="outline" disabled={editing} onClick={print}><Download className="h-4 w-4" /> Print / Save as PDF</Button>
            <Button size="sm" variant="outline" disabled={editing} onClick={print}><Printer className="h-4 w-4" /> Print</Button>
          </div>
        </div>

        {platformSuperAdmin && <CollapseSection title={`Platform Super Admin · Source & building match · ${m.building_match_status}`} defaultExpanded={false} className="rounded-md border border-dashed p-3 text-sm">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <div><p className="text-xs text-muted-foreground">Requested address</p><p>{m.address}</p></div>
            <div><p className="text-xs text-muted-foreground">Resolved address</p><p>{m.formatted_address ?? NA}</p></div>
            <div><p className="text-xs text-muted-foreground">Original report</p><p>{m.source_report_id ? `${m.source_report_id.slice(0, 8).toUpperCase()} · retained unchanged` : "Original source scan"}</p></div>
            <div><p className="text-xs text-muted-foreground">{visualSource?.provider === "upload" ? "Google building resource · not imported" : "Google building resource / ID"}</p><p>{m.source_building_name ?? NA}{m.source_building_id ? ` / ${m.source_building_id}` : ""}</p></div>
            <div><p className="text-xs text-muted-foreground">{visualSource?.provider === "upload" ? "Solar building center · not imported" : "Solar building center"}</p><p>{typeof sourceCenter?.lat === "number" && typeof sourceCenter?.lng === "number" ? `${sourceCenter.lat.toFixed(7)}, ${sourceCenter.lng.toFixed(7)}` : NA}</p></div>
            <div><p className="text-xs text-muted-foreground">{visualSource?.provider === "upload" ? "Uploaded ortho calibration center" : "Geocoder location · not building center"}</p><p>{typeof m.lat === "number" && typeof m.lng === "number" ? `${m.lat.toFixed(7)}, ${m.lng.toFixed(7)}` : NA}</p></div>
            <div><p className="text-xs text-muted-foreground">{visualSource?.provider === "upload" ? "Numerical provider imagery · not imported" : "Source imagery date / quality"}</p><p>{m.imagery_date ?? NA} / {m.imagery_quality ?? NA}</p></div>
            <div><p className="text-xs text-muted-foreground">Original upstream response</p><p>{m.source_raw ? "Retained unmodified" : visualSource?.provider === "upload" ? "Not imported into this independent ortho report" : "Not retained by this older report"}</p></div>
            <div><p className="text-xs text-muted-foreground">Tracing imagery</p><p>{traceMetadata ? "Date unknown; separate from Solar source imagery" : "Not a traced correction"}</p></div>
          </div>
          {visualSource && <div className="mt-3 rounded-md bg-muted/40 p-2">
            <p className="text-xs font-semibold">Saved visual tracing source · {visualSource.providerLabel}</p>
            <p className="text-xs text-muted-foreground">Capture: {visualSource.captureDate ?? "Unknown"} · Coverage: {visualSource.coverageReview.replaceAll("_", " ")} · {visualSource.calibrationStatus.replaceAll("_", " ")}</p>
            <p className="text-xs text-muted-foreground">Scale: {visualSource.scale} · Projection: {visualSource.projection} · Attribution: {visualSource.attribution}</p>
            <p className="text-xs text-muted-foreground">Visual source only. Numerical source remains {m.provider}; switching imagery did not remeasure this report or establish improved accuracy.</p>
          </div>}
          {traceMetadata?.tracingImageryNote && <p className="mt-2 text-xs text-muted-foreground">{traceMetadata.tracingImageryNote}</p>}
          <div className="no-print mt-3 flex flex-wrap items-center gap-2">
            {canEdit && m.building_match_status !== "confirmed" && <Button size="sm" variant="outline" disabled={reviewingBuilding} onClick={() => void setBuildingStatus("confirmed")}><Check className="h-4 w-4" /> Confirm this is the intended building</Button>}
            {canEdit && m.building_match_status === "confirmed" && <Button size="sm" variant="outline" disabled={reviewingBuilding} onClick={() => void setBuildingStatus("unverified")}>Return to unverified</Button>}
            {canEdit && m.building_match_status !== "rejected" && <Button size="sm" variant="ghost" disabled={reviewingBuilding} onClick={() => void setBuildingStatus("rejected")}>Wrong building</Button>}
            <p className="text-xs text-muted-foreground">Review changes identity status only; it never changes area, edges, or the original response.</p>
          </div>
        </CollapseSection>}

        {!independentVisualSource && viewCenter && <GooglePropertyPictures key={m.id} lat={viewCenter.lat} lng={viewCenter.lng} address={m.formatted_address ?? m.address} imageryDate={m.imagery_date} />}

        <div className="grid gap-4 lg:grid-cols-5">
          <CollapseSection title="Roof geometry · provider-separate" className="lg:col-span-3">
            <p className="mb-2 text-xs text-muted-foreground">Geometry only — centered on the saved building when available. Use Google satellite imagery above for the real property picture and imagery zoom. These saved roof outlines remain separate from provider maps.</p>
            <TransformWrapper key={m.id} minScale={1} maxScale={6} wheel={{ step: 0.08 }} panning={{ excluded: ["roof-handle"] }} doubleClick={{ disabled: true }} onTransform={(_, state) => setZoom(state.scale)}>
              {({ zoomIn, zoomOut, resetTransform }) => <>
                <div className="no-print mb-2 flex items-center gap-1" role="toolbar" aria-label="Roof geometry zoom">
                  <Button size="icon" variant="outline" title="Zoom in geometry" aria-label="Zoom in roof geometry" disabled={zoom >= 6} onClick={() => zoomIn()}><ZoomIn className="h-4 w-4" /></Button>
                  <Button size="icon" variant="outline" title="Zoom out geometry" aria-label="Zoom out roof geometry" disabled={zoom <= 1} onClick={() => zoomOut()}><ZoomOut className="h-4 w-4" /></Button>
                  <Button size="icon" variant="outline" title="Reset roof view" aria-label="Reset roof view" onClick={() => resetTransform()}><Scan className="h-4 w-4" /></Button>
                  <span className="ml-2 text-xs tabular-nums text-muted-foreground" aria-label="Roof zoom level">{Math.round(zoom * 100)}%</span>
                </div>
                <div className="overflow-hidden rounded-md border bg-muted" aria-label="Roof geometry viewport">
                  <TransformComponent wrapperStyle={{ width: "100%", aspectRatio: `${IMG_W}/${IMG_H}` }} contentStyle={{ width: "100%", height: "100%" }}>
                    <div className="relative h-full w-full">
                      {viewCenter && shown.length > 0 && (
                        <svg ref={svgRef} viewBox={`0 0 ${IMG_W} ${IMG_H}`} className="absolute inset-0 h-full w-full touch-none">
                          {shown.map((p, i) => {
                            if (!viewCenter) return null;
                            const a = px(p.ne.lat, p.sw.lng, viewCenter.lat, viewCenter.lng), b = px(p.sw.lat, p.ne.lng, viewCenter.lat, viewCenter.lng);
                            const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
                            const corners = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
                            const c = COLORS[i % COLORS.length];
                            return <g key={i} data-roof-box={i + 1} transform={`rotate(${p.rotationDegrees ?? 0} ${cx} ${cy})`}>
                              {!editing && p.path ? <polygon points={p.path.map((v) => { const pos = px(v.lat, v.lng, viewCenter?.lat ?? 0, viewCenter?.lng ?? 0); return `${pos.x},${pos.y}`; }).join(" ")} fill={c} fillOpacity={p.included === false || p.source === "google-seeded" ? 0.03 : 0.18} stroke={c} strokeWidth={1.5} strokeDasharray={p.included === false || p.source === "google-seeded" ? "5 3" : undefined} /> : <rect x={a.x} y={a.y} width={Math.max(1, b.x - a.x)} height={Math.max(1, b.y - a.y)} fill={c} fillOpacity={editing ? 0.1 : 0.18} stroke={c} strokeWidth={editing ? 2.5 : 1.5} strokeDasharray={editing ? "5 3" : undefined} />}
                              <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight={700} className="fill-background stroke-foreground" strokeWidth={2.5} paintOrder="stroke">{i + 1}{p.structure ? ` · ${p.structure}` : ""}</text>
                              {editing && <>
                                {corners.map((pt, ci) => <circle key={ci} aria-label={`Resize box ${i + 1} corner ${ci + 1}`} cx={pt.x} cy={pt.y} r={7 / Math.sqrt(zoom)} className="roof-handle fill-background stroke-primary cursor-move" strokeWidth={2.5 / zoom} onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); setDrag({ i, corner: ci }); }} />)}
                                <line x1={cx} y1={a.y} x2={cx} y2={a.y - 24 / Math.sqrt(zoom)} className="stroke-primary" strokeWidth={2 / zoom} />
                                <circle aria-label={`Drag to rotate box ${i + 1}`} cx={cx} cy={a.y - 24 / Math.sqrt(zoom)} r={8 / Math.sqrt(zoom)} className="roof-handle fill-background stroke-primary cursor-grab" strokeWidth={2.5 / zoom} onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); setDrag({ i, corner: -1 }); }}><title>Rotate box {i + 1}</title></circle>
                              </>}
                            </g>;
                          })}
                          {showSolar && layout && layout.panels.slice(0, solarN).map((sp, k) => <polygon key={`sp${k}`} data-solar-panel={k + 1} points={panelCorners(sp, layout.panelHeightM, layout.panelWidthM).map((v) => { const pos = px(v.lat, v.lng, viewCenter?.lat ?? 0, viewCenter?.lng ?? 0); return `${pos.x},${pos.y}`; }).join(" ")} className="fill-primary stroke-primary-foreground" fillOpacity={0.85} strokeWidth={0.6} pointerEvents="none" />)}
                        </svg>
                      )}
                    </div>
                  </TransformComponent>
                </div>
              </>}
            </TransformWrapper>
            <p className="mt-1 text-xs text-muted-foreground">{editing
              ? "Approximate adjusted-box estimate, not actual facet boundaries. Overlapping boxes may double-count coverage; verify before ordering."
              : traced ? "Labeled hand-traced outlines; dashed guides/excluded facets do not count. Property boundaries require verification. The original imagery remains identified in saved provenance and is viewed only in its separate tracing workflow." : "Google plane bounding boxes are approximate extents, not roof edges or proof of detached-building coverage. Verify the closest-building match and roof scope before ordering."}</p>
          </CollapseSection>
          <div className="space-y-3 lg:col-span-2">
            {layout ? <div className="no-print rounded-md border p-3 text-sm" aria-label="Solar panel layout">
              <CollapseSection title="Solar panel layout"><div className="flex items-center justify-end">
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground"><input type="checkbox" checked={showSolar} onChange={(e) => setShowSolar(e.target.checked)} />Show on map</label></div>
              <p className="mt-1 text-2xl font-bold tabular-nums">{solarN} <span className="text-sm font-normal">of {layout.panels.length} panels that fit</span></p>
              <input type="range" aria-label="Number of solar panels" min={0} max={layout.panels.length} value={solarN} onChange={(e) => { const n = +e.target.value; setSolarN(n); window.dispatchEvent(new CustomEvent("solar-panel-count", { detail: n })); }} className="mt-2 h-8 w-full accent-primary" />
              <p className="mt-1 text-xs text-muted-foreground">Same as Buddy Scope: Google's suggested panel spots, best-producing first ({layout.panelWidthM.toFixed(2)} × {layout.panelHeightM.toFixed(2)} m panels). The count feeds the Solar estimate below.</p></CollapseSection>
            </div> : m.solar ? <p className="no-print rounded-md border p-3 text-xs text-muted-foreground">This report was saved before panel spots were stored. Re-measure the roof to see the solar panel layout.</p> : null}
            <CollapseSection title="Roof totals"><div className="grid grid-cols-2 gap-2 text-sm">
              <Stat k={editing ? "Adjusted base roof area" : "Base roof area · no waste"} v={`${fmtSqft(shownSqft)} sq ft`} />
              <Stat k="Exact base squares · no waste" v={fmtSquares(squares(shownSqft))} />
              <Stat k="Average pitch" v={fmtPitch(dt ? dt.pitchDegrees : Number(m.pitch_degrees))} />
              <Stat k={editing ? "Adjustment boxes" : "Roof planes"} v={String(editing ? draft.length : m.facets ?? planes.length)} />
              <Stat k="Footprint" v={`${fmtSqft(dt ? dt.groundSqft : Number(m.ground_sqft ?? 0))} sq ft`} />
              <Stat k="Flat / low-slope" v={`${dt ? dt.flatPct : m.flat_pct ?? 0}%`} />
            </div>
            </CollapseSection>
            <CollapseSection title={`Ordering · selected report waste ${qty.wastePct}%`} className="rounded-md border p-3">
              <label className="no-print mt-2 flex items-center gap-2 text-sm">Waste %<input aria-label="Report waste percent" type="number" min={0} max={25} step={1} value={waste} onChange={(e) => setWaste(Math.min(25, Math.max(0, Number(e.target.value) || 0)))} className="h-8 w-20 rounded-md border bg-background px-2" /></label>
              <div className="mt-2 grid grid-cols-2 gap-2"><Stat k="Waste area added" v={`${fmtSqft(qty.wasteSqft)} sq ft`} /><Stat k="Area including waste" v={`${fmtSqft(qty.totalSqft)} sq ft`} /><Stat k="Order squares · bundle-rounded" v={fmtSquares(qty.orderSquares)} /></div>
              <table className="mt-2 w-full text-sm"><tbody>{WASTES.map((w) => <tr key={w} className={w === waste ? "font-bold text-primary" : ""}><td>{w}% waste</td><td className="text-right">{fmtSquares(squaresWithWaste(shownSqft, w))} sq</td></tr>)}</tbody></table>
              <p className="mt-1 text-xs text-muted-foreground">Order squares round up to 1/3 square, not GAF's whole-square convention. Base area never changes. Selection applies to this print/export only; saved scan retains {Number(m.waste_pct)}% waste.</p>
            </CollapseSection>
          </div>
        </div>
        {scopeRows.length > 0 && <CollapseSection title="Included structure areas · no waste" className="border-y py-3 text-sm">{scopeRows.map((r) => <p key={r.name}>{r.name}: {fmtSqft(r.area)} sq ft · {fmtSquares(squares(r.area))} exact squares{r.area === 0 ? " · excluded" : ""}</p>)}<p className="font-semibold">Combined included total: {fmtSqft(sqft)} sq ft · {fmtSquares(squares(sqft))} exact squares</p></CollapseSection>}

        <CollapseSection title={editing ? "Adjustment boxes" : "Roof planes"} className="rounded-md border"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2">{editing ? "Box" : "Plane"}</th><th className="p-2">Pitch</th>{editing ? <th className="p-2">Rotation</th> : <th className="p-2">Faces</th>}<th className="p-2 text-right">Area (sq ft)</th><th className="p-2 text-right">Squares</th><th className="p-2 text-right">Footprint (sq ft)</th>{editing && <th className="p-2 text-right">Remove</th>}</tr></thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={editing ? 7 : 6} className="p-2 text-muted-foreground">Plane details weren't saved for this older measurement. Press Measure again for the full breakdown.</td></tr>}
              {shown.map((p, i) => {
                const row = dt?.rows[i];
                const a = sqftFromM2(row?.areaM2 ?? p.areaM2);
                const g = row ? sqftFromM2(row.groundAreaM2) : p.groundAreaM2 ? sqftFromM2(p.groundAreaM2) : null;
                return (
                  <tr key={i} className="border-t">
                    <td className="p-2"><span className="mr-2 inline-block h-3 w-3 rounded-sm align-middle" style={{ background: COLORS[i % COLORS.length] }} />{i + 1}{p.structure ? ` · ${p.structure}` : ""}{p.included === false || p.source === "google-seeded" ? " · excluded/guide" : ""}</td>
                    <td className="p-2">{editing
                      ? <span className="inline-flex items-center gap-1"><input aria-label={`Plane ${i + 1} pitch, rise per 12`} type="number" min={0} max={20} step={1} className="h-8 w-16 rounded-md border border-input bg-background px-2 text-sm" value={Math.round(risePer12(p.pitchDegrees))} onChange={(e) => { const r = Math.min(20, Math.max(0, Number(e.target.value) || 0)); setDraft((d) => d.map((x, xi) => xi === i ? { ...x, pitchDegrees: riseToDegrees(r) } : x)); }} />/12</span>
                      : fmtPitch(p.pitchDegrees)}</td>
                    {editing ? <td className="p-2"><div className="flex items-center gap-1">
                      <Button size="icon" variant="outline" title={`Rotate box ${i + 1} left`} aria-label={`Rotate box ${i + 1} left`} onClick={() => setDraft((d) => d.map((x, xi) => xi === i ? { ...x, rotationDegrees: normalizeBoxRotation((x.rotationDegrees ?? 0) - 15) } : x))}><RotateCcw className="h-4 w-4" /></Button>
                      <input aria-label={`Box ${i + 1} rotation degrees`} type="number" min={0} max={359} className="h-8 w-16 rounded-md border border-input bg-background px-2 text-sm" value={Math.round(p.rotationDegrees ?? 0) % 360} onChange={(e) => setDraft((d) => d.map((x, xi) => xi === i ? { ...x, rotationDegrees: normalizeBoxRotation(Number(e.target.value) || 0) } : x))} />°
                      <Button size="icon" variant="outline" title={`Rotate box ${i + 1} right`} aria-label={`Rotate box ${i + 1} right`} onClick={() => setDraft((d) => d.map((x, xi) => xi === i ? { ...x, rotationDegrees: normalizeBoxRotation((x.rotationDegrees ?? 0) + 15) } : x))}><RotateCw className="h-4 w-4" /></Button>
                    </div></td> : <td className="p-2">{compass(p.azimuthDegrees)}</td>}
                    <td className="p-2 text-right">{fmtSqft(a)}</td>
                    <td className="p-2 text-right">{fmtSquares(squares(a))}</td>
                    <td className="p-2 text-right">{g === null ? NA : fmtSqft(g)}</td>
                    {editing && <td className="p-2 text-right"><Button size="icon" variant="ghost" aria-label={`Remove box ${i + 1}`} disabled={draft.length < 2 || saving} className="text-destructive" onClick={() => setDraft((d) => d.filter((_, xi) => xi !== i))}><Trash2 className="h-4 w-4" /></Button></td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div></CollapseSection>

        {tracedEdges.length > 0 && <CollapseSection title={`Classified traced edges · ${edgeSummary?.complete ? "fully classified" : "review incomplete"}`} className="rounded-md border p-3 text-sm">
          <p className="text-xs text-muted-foreground">Georeferenced polygon boundaries with shared edges deduplicated. 3D lengths use signed uphill plane projection. Level eave/ridge classifications and all roof coverage still require on-site verification.</p>
          {edgeSummary && <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{(["ridge", "hip", "valley", "eave", "rake"] as const).map((kind) => <Stat key={kind} k={`${kind} · classified`} v={edgeSummary.byKind[kind] !== undefined ? `${edgeSummary.byKind[kind]!.toFixed(1)} ft` : "Not classified"} />)}</div>}
          {!edgeSummary?.complete && <p className="mt-2 text-sm text-destructive">Edge review is incomplete: {edgeSummary?.unclassified ?? 0} unclassified, {edgeSummary?.needsReview ?? 0} needing direction or plane correction. Partial values are not a complete roof-edge total.</p>}
          <div className="mt-2 overflow-x-auto"><table className="w-full text-xs"><thead className="bg-muted text-left"><tr><th className="p-2">Type</th><th className="p-2">Facets</th><th className="p-2 text-right">Ground ft</th><th className="p-2 text-right">Reported length</th><th className="p-2">Basis / review</th></tr></thead><tbody>{tracedEdges.map((edge, i) => <tr key={`${edge.id}-${i}`} className="border-t"><td className="p-2 capitalize">{edge.kind}</td><td className="p-2">{edge.facetIndexes.map((index) => `F${index + 1}`).join(" + ")}{edge.shared ? " · shared once" : ""}</td><td className="p-2 text-right">{Number.isFinite(edge.groundLengthFt) ? edge.groundLengthFt.toFixed(1) : NA}</td><td className="p-2 text-right">{typeof edge.lengthFt === "number" && Number.isFinite(edge.lengthFt) ? `${edge.lengthFt.toFixed(1)} ft` : "Not reported"}</td><td className="p-2">{edge.lengthMethod === "3d-plane" ? "3D plane" : edge.lengthMethod === "level-classification" ? "Level classification" : edge.status}{edge.issue ? ` · ${edge.issue}` : ""}</td></tr>)}</tbody></table></div>
        </CollapseSection>}

        <CollapseSection title="Estimated roof lines · separate rectangle model" className="rounded-md border p-3 text-sm">
          {linear.map((st) => (
            <div key={st.structure} className="mt-2">
              {linear.length > 1 && <p className="text-xs font-semibold">{st.structure}</p>}
              <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {LINEAR_FIELDS.map(([k, label]) => <Stat key={k} k={label} v={st.values[k] !== undefined ? `${Math.round(st.values[k]!).toLocaleString()} ft` : st.status === "calculated" ? "Not returned" : k === "valleys" && st.status === "auto_estimate" ? "Set valley wings" : "Not calculated yet"} />)}
                <Stat k={st.perimeterBasis === "traced" ? "Perimeter · traced" : "Perimeter · est."} v={st.perimeterFt ? `${Math.round(st.perimeterFt).toLocaleString()} ft` : "Not calculated yet"} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {st.status === "calculated"
                  ? `Buddy Scope roof-lines estimate (${st.style} roof model), saved ${new Date(st.savedAt!).toLocaleDateString()}.${st.stale ? " Calculated on an older roof report; recalculate to match this one." : ""}`
                  : st.status === "auto_estimate" ? `Approximate Buddy Scope estimate from an equivalent-rectangle model of the ${st.perimeterBasis === "traced" ? "unioned traced footprint" : "Google footprint"} at ${st.autoInputs!.rise}/12 — not a classified edge measurement and not saved yet.`
                  : "Not calculated yet: measure or trace this structure first."}
              </p>
              {st.status === "auto_estimate" && (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {(["gable", "hip"] as const).map((sty) => <Button key={sty} size="sm" variant={st.style === sty ? "default" : "outline"} onClick={() => setLineStyles((x) => ({ ...x, [st.structure]: sty }))}>{sty === "gable" ? "Gable roof" : "Hip roof"}</Button>)}
                  {canEdit && leadId && <Button size="sm" disabled={savingLines === st.structure} onClick={async () => {
                    setSavingLines(st.structure);
                    try { await saveLines({ data: { companyId, leadRecId: leadId, roofMeasurementId: m!.id, structure: st.structure, kind: "roof_lines", source: st.perimeterBasis === "traced" ? "Outline traced on the map" : "Google footprint area, rectangle assumption", inputs: st.autoInputs! } }); window.dispatchEvent(new Event("exterior-measurements-changed")); toast.success(`Roof lines saved for ${st.structure}`); }
                    catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save roof lines"); }
                    finally { setSavingLines(null); }
                  }}>{savingLines === st.structure ? "Saving…" : "Save these lines"}</Button>}
                </div>
              )}
            </div>
          ))}
          {!quick && canEdit && <Button size="sm" variant="outline" className="mt-2" onClick={() => document.getElementById("exterior-measure")?.scrollIntoView({ behavior: "smooth" })}>{linear.some((x) => x.status === "calculated") ? "Recalculate roof lines" : "Add valleys / edit roof lines"}</Button>}
          <p className="mt-2 text-xs text-muted-foreground">Google's roof data gives plane areas and pitches only, never edge lengths. This separate Buddy Scope calculator uses equivalent rectangles, pitch, gable/hip and valley-wing assumptions; its results are approximate and must not be confused with the classified traced edges above. Step/counter flashing isn't calculated.</p>
        </CollapseSection>

        <p className="text-xs text-muted-foreground">Source: {m.provider}. Area is sloped roof area (sq m × 10.7639). Pitch is the area-weighted average. Planes under 2/12 count as flat. Verify on site before ordering materials.</p>

        {platformSuperAdmin && <div className="no-print rounded-lg border border-dashed border-border bg-muted/20 p-3">
          <ImagerySourcesPanel diagnostics companyId={companyId} sourceId={m.id} canEdit={canEdit} center={{ lat: m.lat, lng: m.lng }} />
        </div>}
      </div>
    </div>
  );

  return (
    <Card className="p-4">
      <CollapseSection title={<span className="inline-flex items-center gap-2"><Ruler className="h-4 w-4" /> Roof measurement</span>}>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {list.length > 1 && <select aria-label="Measurement history" className="h-9 max-w-64 rounded-md border border-input bg-background px-2 text-sm" value={m?.id} onChange={(e) => { setSel(e.target.value); setEditing(false); }}>
            {list.map((x, i) => <option key={x.id} value={x.id}>{quick ? `${x.formatted_address ?? x.address} · ` : i === 0 ? "Latest · " : ""}{new Date(x.created_at).toLocaleDateString()}{x.status !== "done" ? " (no data)" : ""}</option>)}
          </select>}
          {canEdit && <Button size="sm" disabled={busy || !address} onClick={() => void go()}>{busy ? "Working…" : m ? "Measure again" : "Measure roof"}</Button>}
          {platformSuperAdmin && canEdit && <Button size="sm" variant="outline" disabled={busy || !address} onClick={() => void startOrtho()}><ImagePlus className="h-4 w-4" /> Start licensed ortho</Button>}
          {canEdit && !access?.sandbox && access && !access.googleSolarUseReviewed && <p className="w-full text-xs text-muted-foreground">{GOOGLE_SOLAR_USE_REVIEW_MESSAGE}</p>}
        </div>
      {error && <div role="alert" className="mt-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"><p className="font-semibold">Measurement request needs attention</p><p className="mt-1">{error}</p><p className="mt-1 text-xs">No replacement report is created from a failed request. Earlier saved reports remain available.</p></div>}
      {!m && <p className="mt-2 text-sm text-muted-foreground">{quick ? `Enter an address above, then choose Measure roof${platformSuperAdmin ? " or Start licensed ortho" : ""}. Nothing is tied to a customer until you save a lead.` : `No measurement yet for ${address || "this address"}. Choose Measure roof for the property report${platformSuperAdmin ? " or Start licensed ortho to use permitted imagery" : ""}.`}</p>}
      {m && !ok && <p className="mt-2 text-sm text-muted-foreground">{m.message}</p>}
      {tracing && m && ok && (
        <RoofTrace diagnostics companyId={companyId} leadId={leadId} measurement={m} onClose={() => setTracing(false)}
          onSaved={(r) => { setList((p) => [r, ...p]); setSel(r.id); setTracing(false); }} />
      )}
      {ok && m && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <Stat k="Base roof area · no waste" v={`${fmtSqft(sqft)} sq ft`} />
            <Stat k="Exact base squares · no waste" v={fmtSquares(Number(m.squares))} />
            <Stat k={`Saved order squares · +${Number(m.waste_pct)}% · bundle-rounded`} v={fmtSquares(Number(m.squares_waste))} />
            <Stat k="Pitch" v={fmtPitch(Number(m.pitch_degrees))} />
            <Stat k="Roof faces" v={String(m.facets)} />
            <Stat k="Flat area" v={`${m.flat_pct}%`} />
            <Stat k="Solar imagery date" v={m.imagery_date ?? "—"} />
            <Stat k="Measured" v={new Date(m.created_at).toLocaleDateString()} />
          </div>
          <Button size="sm" variant="ghost" className="mt-2" aria-expanded={open} onClick={() => { setOpen((o) => !o); setFull(false); setEditing(false); }}>
            {open ? "Collapse report" : "View full measurement report"} <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </Button>
          {open && report}
        </>
      )}
      </CollapseSection>
    </Card>
  );
}

const Stat = ({ k, v }: { k: string; v: string }) => <div className="rounded-md bg-muted p-2"><p className="text-xs text-muted-foreground">{k}</p><p className="font-semibold">{v}</p></div>;
