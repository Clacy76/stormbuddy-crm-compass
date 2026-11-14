import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useServerFn } from "@tanstack/react-start";
import { Check, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { saveTracedRoof } from "@/lib/measure.functions";
import { fmtPitch, fmtSqft, fmtSquares, risePer12, riseToDegrees, squares } from "@/lib/roof-math";
import { polygonGroundM2, seedFacetsFromSegments, traceFacetError, traceTotals, type ScanSegment, type TraceFacet } from "@/lib/roof-trace";
import { classifyTracedEdges, traceEdgeInputError, tracedEdgeTotals, TRACE_EDGE_KINDS, type TracedEdge, type TraceEdgeKindInput } from "@/lib/roof-edges";
import { GOOGLE_MAP_AUTH_MESSAGE, loadRoofGoogleMaps, subscribeToGoogleMapAuthFailure } from "@/lib/google-maps-loader";
import { ImagerySourcesPanel, type ImageryReferenceView } from "@/components/app/ImagerySourcesPanel";
import { calibrationError, imageryTraceError, uploadedImageBounds, type ImagerySelection, type VisualSourceSnapshot } from "@/lib/roof-imagery";
import { Button } from "@/components/ui/button";
import type { Tables } from "@/integrations/supabase/types";

const COLORS = ["#FF783D", "#3B82F6", "#22C55E", "#A855F7", "#EAB308", "#EC4899", "#14B8A6", "#F97316"];
const KEY = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] as string | undefined;
const CHANNEL = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID"] as string | undefined;

type G = { maps: any };
const g = (): G | null => (window as unknown as { google?: G }).google ?? null;

/** Georeferenced multi-structure tracing. Pitch affects area once; edge 3D length uses each facet's uphill plane direction. */
export function RoofTrace({ companyId, leadId, measurement, onSaved, onClose }: {
  companyId: string;
  leadId?: string | null | undefined;
  measurement: Tables<"roof_measurements">;
  onSaved: (row: Tables<"roof_measurements">) => void;
  onClose: () => void;
}) {
  const segments = (Array.isArray(measurement.segments) ? measurement.segments : []) as unknown as ScanSegment[];
  const [facets, setFacets] = useState<TraceFacet[]>(() => seedFacetsFromSegments(segments));
  const [edgeKinds, setEdgeKinds] = useState<Record<string, TraceEdgeKindInput>>(() => {
    const saved = Array.isArray(measurement.trace_edges) ? measurement.trace_edges as unknown as TracedEdge[] : [];
    return Object.fromEntries(saved.filter((edge) => edge.id && edge.kind).map((edge) => [edge.id, edge.kind]));
  });
  const [sel, setSel] = useState(0);
  const [drawing, setDrawing] = useState(false);
  const [structure, setStructure] = useState("Main house");
  const [pending, setPending] = useState<{ lat: number; lng: number }[]>([]);
  const [ready, setReady] = useState(false);
  const [mapErr, setMapErr] = useState<string | null>(null);
  const [mapAttempt, setMapAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const savedVisual = measurement.visual_source && !Array.isArray(measurement.visual_source) ? measurement.visual_source as unknown as VisualSourceSnapshot : null;
  const [imagerySelection, setImagerySelection] = useState<ImagerySelection>(savedVisual ? { provider: savedVisual.provider, referenceId: savedVisual.referenceId, coverageReview: savedVisual.coverageReview, calibration: savedVisual.calibration ?? null } : { provider: "google_maps", coverageReview: "not_reviewed", calibration: null });
  const [imageryReference, setImageryReference] = useState<ImageryReferenceView | null>(null);
  const overlayRef = useRef<any>(null);
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const polysRef = useRef<any[]>([]);
  const pendingLineRef = useRef<any>(null);
  const facetsRef = useRef(facets);
  facetsRef.current = facets;
  const drawingRef = useRef(drawing);
  drawingRef.current = drawing;
  const saveFn = useServerFn(saveTracedRoof);

  const totals = useMemo(() => traceTotals(facets), [facets]);
  const edges = useMemo(() => classifyTracedEdges(facets, edgeKinds), [facets, edgeKinds]);
  const edgeTotals = useMemo(() => tracedEdgeTotals(edges), [edges]);
  const validation = useMemo(() => traceFacetError(facets) ?? imageryTraceError(imagerySelection, facets) ?? traceEdgeInputError(facets, edgeKinds), [facets, edgeKinds, imagerySelection]);
  const onImagerySelection = useCallback((next: ImagerySelection, reference: ImageryReferenceView | null) => { setImagerySelection(next); setImageryReference(reference); }, []);
  const structures = [...new Set(facets.filter((f) => f.source === "hand-traced").map((f) => f.structure ?? "Main house"))];
  const edgeIds = edges.map((edge) => edge.id).join(";");
  useEffect(() => {
    setEdgeKinds((current) => Object.fromEntries(Object.entries(current).filter(([id]) => edges.some((edge) => edge.id === id))));
    // The ID list changes only when geometry adds/removes an edge.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edgeIds]);

  useEffect(() => subscribeToGoogleMapAuthFailure((message) => { setReady(false); setMapErr(message); }), []);

  // Map readiness requires a tilesloaded event; constructing a Map alone is not proof that Google authorized rendering.
  useEffect(() => {
    let dead = false;
    let tilesTimer = 0;
    setMapErr(null);
    loadRoofGoogleMaps(KEY, CHANNEL).then((gg) => {
      if (dead || !mapEl.current || mapRef.current) return;
      const sourceCenter = measurement.source_building_center as { lat?: number; lng?: number } | null;
      const center = typeof sourceCenter?.lat === "number" && typeof sourceCenter?.lng === "number"
        ? { lat: sourceCenter.lat, lng: sourceCenter.lng }
        : { lat: measurement.lat, lng: measurement.lng };
      const map = new gg.maps.Map(mapEl.current, {
        center, zoom: 20, mapTypeId: "satellite", tilt: 0, clickableIcons: false,
        disableDefaultUI: true, zoomControl: true, gestureHandling: "greedy",
      });
      mapRef.current = map;
      map.addListener("click", (e: any) => {
        if (!e?.latLng || !drawingRef.current) return;
        setPending((p) => [...p, { lat: e.latLng.lat(), lng: e.latLng.lng() }]);
      });
      tilesTimer = window.setTimeout(() => {
        if (!dead) { setReady(false); setMapErr("Google Maps loaded but did not render map tiles. Check the browser key and retry."); }
      }, 20_000);
      gg.maps.event.addListenerOnce(map, "tilesloaded", () => {
        window.clearTimeout(tilesTimer);
        if (!dead) setReady(true);
      });
    }).catch((e) => { if (!dead) setMapErr(e instanceof Error ? e.message : "Map failed to load"); });
    return () => { dead = true; window.clearTimeout(tilesTimer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapAttempt]);

  useEffect(() => {
    overlayRef.current?.setMap(null);
    overlayRef.current = null;
    const gg = g(), map = mapRef.current;
    if (!gg?.maps || !map || !ready || imagerySelection.provider !== "upload" || !imageryReference?.signedUrl || calibrationError(imagerySelection.calibration)) return;
    const bounds = uploadedImageBounds(imagerySelection.calibration!);
    const overlay = new gg.maps.GroundOverlay(imageryReference.signedUrl, new gg.maps.LatLngBounds(bounds.sw, bounds.ne), { map, opacity: 0.9, clickable: false });
    overlayRef.current = overlay;
    map.fitBounds(new gg.maps.LatLngBounds(bounds.sw, bounds.ne));
    return () => { overlay.setMap(null); if (overlayRef.current === overlay) overlayRef.current = null; };
  }, [ready, imagerySelection, imageryReference]);

  useEffect(() => {
    const gg = g(), map = mapRef.current;
    if (!gg?.maps || !map) return;
    pendingLineRef.current?.setMap(null);
    pendingLineRef.current = null;
    if (drawing && pending.length) pendingLineRef.current = new gg.maps.Polyline({ path: pending, map, strokeColor: "#FF783D", strokeWeight: 2, clickable: false });
  }, [drawing, pending, ready]);

  useEffect(() => {
    const gg = g(), map = mapRef.current;
    if (!gg?.maps || !map || !ready) return;
    polysRef.current.forEach((p) => p.setMap(null));
    polysRef.current = facets.map((f, i) => {
      const poly = new gg.maps.Polygon({
        path: f.path, map, editable: true, draggable: false, clickable: true,
        strokeColor: COLORS[i % COLORS.length], strokeWeight: i === sel ? 3 : 2, strokeOpacity: 0.95,
        fillColor: COLORS[i % COLORS.length], fillOpacity: 0.22,
      });
      const sync = () => {
        const path = poly.getPath().getArray().map((p: any) => ({ lat: p.lat(), lng: p.lng() }));
        if (path.length >= 3) setFacets((cur) => cur.map((x, xi) => (xi === i ? { ...x, path } : x)));
      };
      const path = poly.getPath();
      path.addListener("set_at", sync);
      path.addListener("insert_at", sync);
      path.addListener("remove_at", sync);
      poly.addListener("click", (e: any) => {
        setSel(i);
        if (e?.edge != null && e.latLng) poly.getPath().insertAt(e.edge + 1, e.latLng);
      });
      poly.addListener("rightclick", (e: any) => {
        if (e?.vertex != null && poly.getPath().getLength() > 3) poly.getPath().removeAt(e.vertex);
      });
      return poly;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facets.length, ready, sel]);

  const finishFacet = () => {
    if (pending.length < 3) return;
    const previous = [...facets].reverse().find((facet) => facet.source === "hand-traced");
    setFacets((f) => [...f, {
      path: pending,
      pitchDegrees: previous?.pitchDegrees ?? riseToDegrees(4),
      ...(previous?.uphillAzimuthDegrees !== undefined ? { uphillAzimuthDegrees: previous.uphillAzimuthDegrees } : {}),
      source: "hand-traced", structure: structure.trim() || "Main house", included: true,
    }]);
    setPending([]);
    setDrawing(false);
    setSel(facets.length);
  };

  const save = async () => {
    setSaving(true);
    try {
      const r = await saveFn({ data: { companyId, leadRecId: leadId ?? "", sourceId: measurement.id, facets, edgeKinds } });
      toast.success(edgeTotals.complete ? "Traced report and classified edges saved · original kept" : "Traced area saved · edge review remains incomplete");
      onSaved(r);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save traced report"); }
    finally { setSaving(false); }
  };

  return createPortal(
    <div className="pointer-events-auto fixed inset-0 z-50 flex flex-col bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
        <div>
          <h2 className="font-display text-sm font-bold text-ink">Trace roof on map — {measurement.formatted_address ?? measurement.address}</h2>
          <p className="text-xs text-muted-foreground">Approximate scan boxes are excluded guides. Trace every included structure separately. Building match: <strong>{measurement.building_match_status}</strong>; source ID: {measurement.source_building_id ?? "not retained by this older report"}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {drawing ? <>
            <Button size="sm" onClick={finishFacet} disabled={pending.length < 3}><Check className="h-4 w-4" /> Finish facet ({pending.length} corners)</Button>
            <Button size="sm" variant="ghost" onClick={() => { setDrawing(false); setPending([]); }}><X className="h-4 w-4" /> Cancel</Button>
          </> : <>
            <label className="text-sm">Structure <input aria-label="Structure to trace" maxLength={60} value={structure} onChange={(e) => setStructure(e.target.value)} className="h-8 w-44 rounded-md border bg-background px-2" list="roof-structure-names" /></label>
            <datalist id="roof-structure-names"><option value="Main house" /><option value="Guest house / shed" />{structures.map((s) => <option key={s} value={s} />)}</datalist>
            <Button size="sm" variant="outline" onClick={() => setDrawing(true)} disabled={!ready || !!mapErr || facets.length >= 60 || (imagerySelection.provider === "upload" && !!calibrationError(imagerySelection.calibration))}><Plus className="h-4 w-4" /> Trace structure facet</Button>
          </>}
          <Button size="sm" onClick={save} disabled={saving || !!validation || drawing}><Check className="h-4 w-4" /> {saving ? "Saving…" : "Save as new report"}</Button>
          <Button size="sm" variant="ghost" onClick={onClose}><X className="h-4 w-4" /> Close</Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-3">
        <div className="relative min-h-72 lg:col-span-2">
          {mapErr ? <div className="grid h-full place-items-center p-6 text-center text-sm text-muted-foreground"><div className="max-w-lg space-y-3"><p>{mapErr}</p><p>Tracing is paused; the box adjustment tool remains available and no geometry was changed.</p>{mapErr !== GOOGLE_MAP_AUTH_MESSAGE && <Button size="sm" variant="outline" onClick={() => { mapRef.current = null; setReady(false); setMapErr(null); setMapAttempt((n) => n + 1); }}><RefreshCw className="h-4 w-4" /> Retry map</Button>}</div></div>
            : <div ref={mapEl} className="absolute inset-0" aria-label="Satellite map for tracing roof facets" />}
        </div>

        <div className="min-h-0 overflow-y-auto border-t p-3 lg:border-l lg:border-t-0">
          <ImagerySourcesPanel companyId={companyId} sourceId={measurement.id} canEdit center={{ lat: measurement.lat!, lng: measurement.lng! }} onSelectionChange={onImagerySelection} />
          <p className="my-2 text-xs text-muted-foreground">Visual source: <strong>{imagerySelection.provider === "upload" ? "Uploaded reference" : "Google Maps"}</strong>. Numerical source remains <strong>{measurement.provider}</strong>. Save the source selection before saving a new trace.</p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <Stat k="Traced roof area" v={`${fmtSqft(totals.sqft)} sq ft`} />
            <Stat k="Squares (no waste)" v={fmtSquares(squares(totals.sqft))} />
            <Stat k="Footprint" v={`${fmtSqft(totals.groundSqft)} sq ft`} />
            <Stat k="Average pitch" v={fmtPitch(totals.pitchDegrees)} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Scan said {fmtSqft(Number(measurement.sqft ?? 0))} sq ft. Edge totals use classified traced geometry only; {edgeTotals.complete ? "this edge set is fully classified, pending on-site verification." : `${edgeTotals.unclassified} unclassified and ${edgeTotals.needsReview} needing direction/plane review.`}</p>
          {validation && <p role="status" className="mt-2 text-sm text-destructive">{validation}</p>}
          {structures.map((s) => <label key={s} className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" aria-label={`Include ${s}`} checked={facets.some((f) => (f.structure ?? "Main house") === s && f.source === "hand-traced" && f.included !== false)} onChange={(e) => setFacets((fs) => fs.map((f) => (f.structure ?? "Main house") === s && f.source === "hand-traced" ? { ...f, included: e.target.checked } : f))} />{s}: {fmtSqft(traceTotals(facets.filter((f) => (f.structure ?? "Main house") === s).map((f) => ({ ...f, included: true }))).sqft)} sq ft</label>)}

          <div className="mt-3 space-y-2">
            {totals.rows.map((r, i) => <div key={i} className={`rounded-md border p-2 text-sm ${i === sel ? "border-primary" : ""}`} onClick={() => setSel(i)}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold"><span className="inline-block h-3 w-3 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />Facet {i + 1}</span>
                <Button size="icon" variant="ghost" aria-label={`Remove facet ${i + 1}`} className="text-destructive" onClick={(e) => { e.stopPropagation(); setFacets((f) => f.filter((_, xi) => xi !== i)); setSel(0); }}><Trash2 className="h-4 w-4" /></Button>
              </div>
              {r.source === "hand-traced" && <div className="mt-1 grid gap-1 sm:grid-cols-2">
                <label className="text-xs">Structure<input aria-label={`Facet ${i + 1} structure`} maxLength={60} value={r.structure ?? "Main house"} onClick={(e) => e.stopPropagation()} onChange={(e) => setFacets((f) => f.map((x, xi) => xi === i ? { ...x, structure: e.target.value } : x))} className="h-7 w-full rounded-md border bg-background px-1" /></label>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" aria-label={`Include facet ${i + 1}`} checked={r.included !== false} onClick={(e) => e.stopPropagation()} onChange={(e) => setFacets((f) => f.map((x, xi) => xi === i ? { ...x, included: e.target.checked } : x))} />Include this facet</label>
              </div>}
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <label className="flex items-center gap-1">Pitch<input aria-label={`Facet ${i + 1} pitch, rise per 12`} type="number" min={0} max={20} step={1} className="h-7 w-14 rounded-md border border-input bg-background px-1 text-sm" value={Math.round(risePer12(r.pitchDegrees))} onClick={(e) => e.stopPropagation()} onChange={(e) => { const rise = Math.min(20, Math.max(0, Number(e.target.value) || 0)); setFacets((f) => f.map((x, xi) => xi === i ? { ...x, pitchDegrees: riseToDegrees(rise) } : x)); }} />/12</label>
                {r.source === "hand-traced" && <label className="flex items-center gap-1">Uphill °<input aria-label={`Facet ${i + 1} uphill azimuth`} type="number" min={0} max={359} step={1} placeholder="Needed for 3D" className="h-7 w-24 rounded-md border border-input bg-background px-1 text-sm" value={r.uphillAzimuthDegrees ?? ""} onClick={(e) => e.stopPropagation()} onChange={(e) => setFacets((f) => f.map((x, xi) => {
                  if (xi !== i) return x;
                  if (!e.target.value) { const next = { ...x }; delete next.uphillAzimuthDegrees; return next; }
                  return { ...x, uphillAzimuthDegrees: Number(e.target.value) };
                }))} /></label>}
                <span>Footprint {fmtSqft(polygonGroundM2(r.path) * 10.7639)} sq ft</span><span>Slope {fmtSqft(r.areaM2 * 10.7639)} sq ft</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{r.source === "google-seeded" ? "Approximate guide · always excluded" : "Uphill azimuth: 0° north, 90° east. Required for 3D hip/valley/rake lengths."}</p>
            </div>)}
          </div>

          <section className="mt-4 border-t pt-3" aria-label="Classified traced edges">
            <h3 className="font-display text-sm font-bold">Classified traced edges</h3>
            <p className="mt-1 text-xs text-muted-foreground">Shared boundaries count once. Eave/ridge without plane directions use the level-edge classification; hips, valleys and rakes require 3D plane geometry. Nothing is inferred from a bounding rectangle.</p>
            <div className="mt-2 space-y-2">{edges.map((edge, i) => <div key={edge.id} className="rounded-md border p-2 text-xs">
              <label className="flex flex-wrap items-center gap-2">Edge {i + 1}<select aria-label={`Edge ${i + 1} classification`} value={edge.kind} onChange={(e) => setEdgeKinds((current) => ({ ...current, [edge.id]: e.target.value as TraceEdgeKindInput }))} className="h-8 rounded-md border bg-background px-1"><option value="unclassified">Choose type</option>{TRACE_EDGE_KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}</select><span>{edge.facetIndexes.map((index) => `F${index + 1}`).join(" + ")}{edge.shared ? " · shared, counted once" : ""}</span></label>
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
