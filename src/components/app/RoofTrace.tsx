import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useServerFn } from "@tanstack/react-start";
import { Check, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { saveTracedRoof } from "@/lib/measure.functions";
import { fmtPitch, fmtSqft, fmtSquares, risePer12, riseToDegrees, squares } from "@/lib/roof-math";
import { polygonGroundM2, seedFacetsFromSegments, traceFacetError, traceTotals, type ScanSegment, type TraceFacet } from "@/lib/roof-trace";
import { Button } from "@/components/ui/button";
import type { Tables } from "@/integrations/supabase/types";

const COLORS = ["#FF783D", "#3B82F6", "#22C55E", "#A855F7", "#EAB308", "#EC4899", "#14B8A6", "#F97316"];
const KEY = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] as string | undefined;
const CHANNEL = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID"] as string | undefined;

type G = { maps: any };
const g = (): G | null => (window as unknown as { google?: G }).google ?? null;

let loader: Promise<G> | null = null;
/** Loads the Maps JS API once (async + callback + tracking channel). */
function loadMaps(): Promise<G> {
  if (loader) return loader;
  loader = new Promise((resolve, reject) => {
    const existing = g();
    if (existing?.maps) return resolve(existing);
    if (!KEY) return reject(new Error("Map key not configured"));
    const w = window as unknown as Record<string, unknown>;
    w["__roofTraceInit"] = () => { const gg = g(); if (gg?.maps) resolve(gg); else reject(new Error("Map initialization failed")); };
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${KEY}&loading=async&callback=__roofTraceInit${CHANNEL ? `&channel=${CHANNEL}` : ""}`;
    s.async = true;
    s.onerror = () => reject(new Error("Google Maps failed to load"));
    document.head.appendChild(s);
  });
  return loader;
}

/**
 * Trace roof facets on a satellite map to correct what the scan missed.
 * Every area is computed from lat/lng polygon geometry — zooming or resizing
 * the map cannot change a measurement. Pitch is applied once per facet.
 */
export function RoofTrace({ companyId, leadId, measurement, onSaved, onClose }: {
  companyId: string;
  leadId?: string | null | undefined;
  measurement: Tables<"roof_measurements">;
  onSaved: (row: Tables<"roof_measurements">) => void;
  onClose: () => void;
}) {
  const segments = (Array.isArray(measurement.segments) ? measurement.segments : []) as unknown as ScanSegment[];
  const [facets, setFacets] = useState<TraceFacet[]>(() => seedFacetsFromSegments(segments));
  const [sel, setSel] = useState(0);
  const [drawing, setDrawing] = useState(false);
  const [structure, setStructure] = useState("Main house");
  const [pending, setPending] = useState<{ lat: number; lng: number }[]>([]);
  const [ready, setReady] = useState(false);
  const [mapErr, setMapErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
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
  const validation = useMemo(() => traceFacetError(facets), [facets]);
  const structures = [...new Set(facets.filter((f) => f.source === "hand-traced").map((f) => f.structure ?? "Main house"))];

  // Init the map once.
  useEffect(() => {
    let dead = false;
    loadMaps().then((gg) => {
      if (dead || !mapEl.current || mapRef.current) return;
      mapRef.current = new gg.maps.Map(mapEl.current, {
        center: { lat: measurement.lat, lng: measurement.lng },
        zoom: 20, mapTypeId: "satellite", tilt: 0, clickableIcons: false,
        disableDefaultUI: true, zoomControl: true, gestureHandling: "greedy",
      });
      mapRef.current.addListener("click", (e: any) => {
        if (!e?.latLng || !drawingRef.current) return;
        setPending((p) => [...p, { lat: e.latLng.lat(), lng: e.latLng.lng() }]);
      });
      setReady(true);
    }).catch((e) => setMapErr(e instanceof Error ? e.message : "Map failed to load"));
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pending drawing polyline.
  useEffect(() => {
    const gg = g(), map = mapRef.current;
    if (!gg?.maps || !map) return;
    pendingLineRef.current?.setMap(null);
    pendingLineRef.current = null;
    if (drawing && pending.length) {
      pendingLineRef.current = new gg.maps.Polyline({ path: pending, map, strokeColor: "#FF783D", strokeWeight: 2, clickable: false });
    }
  }, [drawing, pending, ready]);

  // Reconcile editable polygons with facet state.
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
        // Click an edge to insert a corner there.
        if (e?.edge != null && e.latLng) { poly.getPath().insertAt(e.edge + 1, e.latLng); }
      });
      poly.addListener("rightclick", (e: any) => {
        // Right-click a corner to delete it (keep at least 3).
        if (e?.vertex != null && poly.getPath().getLength() > 3) poly.getPath().removeAt(e.vertex);
      });
      return poly;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facets.length, ready, sel]);

  const finishFacet = () => {
    if (pending.length < 3) return;
    const pitch = facets.at(-1)?.pitchDegrees ?? riseToDegrees(4);
    setFacets((f) => [...f, { path: pending, pitchDegrees: pitch, source: "hand-traced", structure: structure.trim() || "Main house", included: true }]);
    setPending([]);
    setDrawing(false);
    setSel(facets.length);
  };

  const save = async () => {
    setSaving(true);
    try {
      const r = await saveFn({ data: { companyId, leadRecId: leadId ?? "", sourceId: measurement.id, facets } });
      toast.success("Traced report saved · original scan kept in history");
      onSaved(r);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save traced report"); }
    finally { setSaving(false); }
  };

  return createPortal(
    <div className="pointer-events-auto fixed inset-0 z-50 flex flex-col bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
        <div>
          <h2 className="font-display text-sm font-bold text-ink">Trace roof on map — {measurement.formatted_address ?? measurement.address}</h2>
          <p className="text-xs text-muted-foreground">Approximate scan boxes are area-calibrated guides, not actual facet boundaries; they are excluded from totals. Detached roofs are not automatically discovered. Trace each visible structure separately, excluding neighboring properties.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {drawing ? (
            <>
              <Button size="sm" onClick={finishFacet} disabled={pending.length < 3}><Check className="h-4 w-4" /> Finish facet ({pending.length} corners)</Button>
              <Button size="sm" variant="ghost" onClick={() => { setDrawing(false); setPending([]); }}><X className="h-4 w-4" /> Cancel</Button>
            </>
          ) : (
            <><label className="text-sm">Structure <input aria-label="Structure to trace" maxLength={60} value={structure} onChange={(e) => setStructure(e.target.value)} className="h-8 w-44 rounded-md border bg-background px-2" list="roof-structure-names" /></label><datalist id="roof-structure-names"><option value="Main house" /><option value="Guest house / shed" />{structures.map((s) => <option key={s} value={s} />)}</datalist><Button size="sm" variant="outline" onClick={() => setDrawing(true)} disabled={!ready || !!mapErr || facets.length >= 60}><Plus className="h-4 w-4" /> Trace structure facet</Button></>
          )}
          <Button size="sm" onClick={save} disabled={saving || !!validation || drawing}><Check className="h-4 w-4" /> {saving ? "Saving…" : "Save as new report"}</Button>
          <Button size="sm" variant="ghost" onClick={onClose}><X className="h-4 w-4" /> Close</Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-3">
        <div className="relative min-h-72 lg:col-span-2">
          {mapErr
            ? <p className="grid h-full place-items-center p-6 text-center text-sm text-muted-foreground">{mapErr}. The box adjustment tool still works without the map.</p>
            : <div ref={mapEl} className="absolute inset-0" aria-label="Satellite map for tracing roof facets" />}
        </div>

        <div className="min-h-0 overflow-y-auto border-t p-3 lg:border-l lg:border-t-0">
          <div className="grid grid-cols-2 gap-2 text-sm">
            <Stat k="Traced roof area" v={`${fmtSqft(totals.sqft)} sq ft`} />
            <Stat k="Squares (no waste)" v={fmtSquares(squares(totals.sqft))} />
            <Stat k="Footprint" v={`${fmtSqft(totals.groundSqft)} sq ft`} />
            <Stat k="Average pitch" v={fmtPitch(totals.pitchDegrees)} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Scan said {fmtSqft(Number(measurement.sqft ?? 0))} sq ft. Ridge, hip, valley, rake and eave lengths stay unavailable — they aren't guessed from outlines.</p>
          {validation && <p role="status" className="mt-2 text-sm text-destructive">{validation}</p>}
          {structures.map((s) => <label key={s} className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" aria-label={`Include ${s}`} checked={facets.some((f) => (f.structure ?? "Main house") === s && f.source === "hand-traced" && f.included !== false)} onChange={(e) => setFacets((fs) => fs.map((f) => (f.structure ?? "Main house") === s && f.source === "hand-traced" ? { ...f, included: e.target.checked } : f))} />{s}: {fmtSqft(traceTotals(facets.filter((f) => (f.structure ?? "Main house") === s).map((f) => ({ ...f, included: true }))).sqft)} sq ft</label>)}

          <div className="mt-3 space-y-2">
            {totals.rows.map((r, i) => (
              <div key={i} className={`rounded-md border p-2 text-sm ${i === sel ? "border-primary" : ""}`} onClick={() => setSel(i)}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="inline-block h-3 w-3 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
                    Facet {i + 1}
                    <span className="text-xs font-normal text-muted-foreground">{r.source === "google-seeded" ? "Approximate guide · excluded" : `${r.structure ?? "Main house"} · ${r.included === false ? "excluded" : "hand-traced"}`}</span>
                  </span>
                  <Button size="icon" variant="ghost" aria-label={`Remove facet ${i + 1}`} className="text-destructive"
                    onClick={(e) => { e.stopPropagation(); setFacets((f) => f.filter((_, xi) => xi !== i)); setSel(0); }}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <label className="flex items-center gap-1">Pitch
                    <input aria-label={`Facet ${i + 1} pitch, rise per 12`} type="number" min={0} max={20} step={1}
                      className="h-7 w-14 rounded-md border border-input bg-background px-1 text-sm"
                      value={Math.round(risePer12(r.pitchDegrees))}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => { const rise = Math.min(20, Math.max(0, Number(e.target.value) || 0)); setFacets((f) => f.map((x, xi) => (xi === i ? { ...x, pitchDegrees: riseToDegrees(rise) } : x))); }} />
                    /12</label>
                  <span>Footprint {fmtSqft(polygonGroundM2(r.path) * 10.7639)} sq ft</span>
                  <span>Slope {fmtSqft(r.areaM2 * 10.7639)} sq ft</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>, document.body
  );
}

const Stat = ({ k, v }: { k: string; v: string }) => <div className="rounded-md bg-muted p-2"><p className="text-xs text-muted-foreground">{k}</p><p className="font-semibold">{v}</p></div>;
