import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, Maximize2, Minimize2, Printer, Ruler, Download } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { measureRoof, IMG_H, IMG_W, IMG_ZOOM } from "@/lib/measure.functions";
import { fmtPitch, fmtSqft, fmtSquares, squares, squaresWithWaste, sqftFromM2 } from "@/lib/roof-math";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Tables } from "@/integrations/supabase/types";

type M = Tables<"roof_measurements">;
type Plane = { pitchDegrees: number; azimuthDegrees: number; areaM2: number; groundAreaM2: number; sw: { lat: number; lng: number }; ne: { lat: number; lng: number } };
const WASTES = [0, 5, 10, 15, 20];
const COLORS = ["#FF783D", "#3B82F6", "#22C55E", "#A855F7", "#EAB308", "#EC4899", "#14B8A6", "#F97316"];
const NA = "Not available";
const KEY = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] as string | undefined;

/** Web-Mercator pixel position inside the static satellite image centered on (cLat,cLng). */
function px(lat: number, lng: number, cLat: number, cLng: number) {
  const world = 256 * 2 ** IMG_ZOOM;
  const X = (l: number) => ((l + 180) / 360) * world;
  const Y = (a: number) => { const s = Math.sin((a * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world; };
  return { x: X(lng) - X(cLng) + IMG_W / 2, y: Y(lat) - Y(cLat) + IMG_H / 2 };
}
const compass = (az: number) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(((az % 360) + 360) % 360 / 45) % 8];

export function RoofMeasure({ companyId, leadId, address, canEdit, focusReport = false }: { companyId: string; leadId: string; address: string; canEdit: boolean; focusReport?: boolean }) {
  const [list, setList] = useState<M[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [waste, setWaste] = useState(10);
  const [imgOk, setImgOk] = useState<Record<string, boolean>>({});
  const [canImg, setCanImg] = useState(false);
  useEffect(() => { if (focusReport) setOpen(true); }, [focusReport, leadId]);
  useEffect(() => { setCanImg(!/-devserver-.*\.lovableproject\.com$/.test(window.location.hostname)); }, []);
  const run = useServerFn(measureRoof);
  useEffect(() => {
    supabase.from("roof_measurements").select("*").eq("company_id", companyId).eq("lead_rec_id", leadId).order("created_at", { ascending: false }).then(({ data }) => setList(data ?? []));
  }, [companyId, leadId]);
  const m = list.find((x) => x.id === sel) ?? list[0];
  useEffect(() => {
    if (!full) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [full]);

  const go = async () => {
    setBusy(true);
    try {
      const r = await run({ data: { companyId, leadRecId: leadId, address } });
      setList((p) => [r, ...p.filter((x) => x.id !== r.id)]); setSel(r.id);
      r.status === "done" ? toast.success("Roof measured · earlier reports kept in history") : toast.message(r.message ?? "No roof data");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Measurement failed"); }
    finally { setBusy(false); }
  };
  const print = () => {
    const el = document.getElementById("roof-report"); if (!el) return;
    el.classList.add("printing"); const done = () => { el.classList.remove("printing"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); window.print();
  };

  const planes = (Array.isArray(m?.segments) ? m.segments : []) as unknown as Plane[];
  const sqft = Number(m?.sqft ?? 0);
  const ok = m?.status === "done";

  const report = ok && m && (
    <div id="roof-report" className={full ? "fixed inset-0 z-50 overflow-y-auto bg-background p-4 sm:p-8" : "mt-4 space-y-4 border-t pt-4"}>
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">StormBuddy · Roof Measurement Report</p>
            <h3 className="font-display text-xl font-bold text-ink">{m.formatted_address ?? m.address}</h3>
            <p className="text-xs text-muted-foreground">Report {m.id.slice(0, 8).toUpperCase()} · measured {new Date(m.created_at).toLocaleString()} · imagery {m.imagery_date ?? NA}{m.imagery_quality ? ` (${m.imagery_quality.toLowerCase()} quality)` : ""}</p>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setFull((f) => !f)}>{full ? <><Minimize2 className="h-4 w-4" /> Exit full screen</> : <><Maximize2 className="h-4 w-4" /> Full screen</>}</Button>
            <Button size="sm" variant="outline" onClick={print}><Download className="h-4 w-4" /> Download PDF</Button>
            <Button size="sm" variant="outline" onClick={print}><Printer className="h-4 w-4" /> Print</Button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <div className="relative overflow-hidden rounded-md border bg-muted" style={{ aspectRatio: `${IMG_W}/${IMG_H}` }}>
              {canImg && KEY && m.lat && m.lng && imgOk[m.id] !== false
                ? <img crossOrigin="anonymous" referrerPolicy="strict-origin-when-cross-origin" src={`https://maps.googleapis.com/maps/api/staticmap?center=${m.lat},${m.lng}&zoom=${IMG_ZOOM}&size=${IMG_W}x${IMG_H}&scale=2&maptype=satellite&key=${KEY}`} onError={() => setImgOk((p) => ({ ...p, [m.id]: false }))} alt={`Satellite view of ${m.address}`} className="absolute inset-0 h-full w-full" />
                : <p className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-muted-foreground">{canImg ? "Property image unavailable for this address." : "The property photo shows on the live preview and published site."}</p>}
              {m.lat && m.lng && planes.length > 0 && (
                <svg viewBox={`0 0 ${IMG_W} ${IMG_H}`} className="absolute inset-0 h-full w-full">
                  {planes.map((p, i) => {
                    const a = px(p.ne.lat, p.sw.lng, m.lat!, m.lng!), b = px(p.sw.lat, p.ne.lng, m.lat!, m.lng!);
                    const c = COLORS[i % COLORS.length];
                    return <g key={i}><rect x={a.x} y={a.y} width={Math.max(1, b.x - a.x)} height={Math.max(1, b.y - a.y)} fill={c} fillOpacity={0.18} stroke={c} strokeWidth={1.5} />
                      <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2} textAnchor="middle" dominantBaseline="middle" fontSize={11} fontWeight={700} fill="#fff" stroke="#000" strokeWidth={2.5} paintOrder="stroke">{i + 1}</text></g>;
                  })}
                </svg>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Colored boxes show the area each numbered roof plane covers, from Google's roof data. They are plane extents, not traced edges.</p>
          </div>
          <div className="space-y-3 lg:col-span-2">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <Stat k="Total roof area" v={`${fmtSqft(sqft)} sq ft`} />
              <Stat k="Squares (measured)" v={fmtSquares(squares(sqft))} />
              <Stat k="Average pitch" v={fmtPitch(Number(m.pitch_degrees))} />
              <Stat k="Roof planes" v={String(m.facets ?? planes.length)} />
              <Stat k="Footprint" v={m.ground_sqft ? `${fmtSqft(Number(m.ground_sqft))} sq ft` : NA} />
              <Stat k="Flat / low-slope" v={`${m.flat_pct ?? 0}%`} />
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Waste (your adjustment)</p>
              <div className="no-print mt-2 flex flex-wrap gap-1">{WASTES.map((w) => <button key={w} onClick={() => setWaste(w)} className={`rounded-md px-3 py-1 text-sm ${waste === w ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{w}%</button>)}</div>
              <table className="mt-2 w-full text-sm"><tbody>{WASTES.map((w) => <tr key={w} className={w === waste ? "font-bold text-primary" : ""}><td>{w}% waste</td><td className="text-right">{fmtSquares(squaresWithWaste(sqft, w))} sq</td></tr>)}</tbody></table>
              <p className="mt-1 text-xs text-muted-foreground">Rounded up to the nearest bundle (1/3 square). Measured area is never changed.</p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2">Plane</th><th className="p-2">Pitch</th><th className="p-2">Faces</th><th className="p-2 text-right">Area (sq ft)</th><th className="p-2 text-right">Squares</th><th className="p-2 text-right">Footprint (sq ft)</th></tr></thead>
            <tbody>
              {planes.length === 0 && <tr><td colSpan={6} className="p-2 text-muted-foreground">Plane details weren't saved for this older measurement. Press Measure again for the full breakdown.</td></tr>}
              {planes.map((p, i) => { const a = sqftFromM2(p.areaM2); return (
                <tr key={i} className="border-t"><td className="p-2"><span className="mr-2 inline-block h-3 w-3 rounded-sm align-middle" style={{ background: COLORS[i % COLORS.length] }} />{i + 1}</td><td className="p-2">{fmtPitch(p.pitchDegrees)}</td><td className="p-2">{compass(p.azimuthDegrees)}</td><td className="p-2 text-right">{fmtSqft(a)}</td><td className="p-2 text-right">{fmtSquares(squares(a))}</td><td className="p-2 text-right">{p.groundAreaM2 ? fmtSqft(sqftFromM2(p.groundAreaM2)) : NA}</td></tr>); })}
            </tbody>
          </table>
        </div>

        <div className="rounded-md border p-3 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Linear measurements</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-6">{["Ridge", "Hips", "Valleys", "Eaves", "Rakes", "Perimeter"].map((x) => <Stat key={x} k={x} v={NA} />)}</div>
          <p className="mt-2 text-xs text-muted-foreground">Google's roof data gives plane areas and pitches but not edge lengths, so these aren't shown rather than guessed.</p>
        </div>

        <p className="text-xs text-muted-foreground">Source: {m.provider}. Area is sloped roof area (sq m × 10.7639). Pitch is the area-weighted average. Planes under 2/12 count as flat. Verify on site before ordering materials.</p>
      </div>
    </div>
  );

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold text-ink"><Ruler className="h-4 w-4" /> Roof measurement</h2>
        <div className="flex flex-wrap items-center gap-2">
          {list.length > 1 && <select aria-label="Measurement history" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={m?.id} onChange={(e) => setSel(e.target.value)}>
            {list.map((x, i) => <option key={x.id} value={x.id}>{i === 0 ? "Latest · " : ""}{new Date(x.created_at).toLocaleDateString()}{x.status !== "done" ? " (no data)" : ""}</option>)}
          </select>}
          {canEdit && <Button size="sm" disabled={busy || !address} onClick={go}>{busy ? "Measuring…" : m ? "Measure again" : "Measure roof"}</Button>}
        </div>
      </div>
      {!m && <p className="mt-2 text-sm text-muted-foreground">No measurement yet for {address || "this address"}.</p>}
      {m && !ok && <p className="mt-2 text-sm text-muted-foreground">{m.message}</p>}
      {ok && m && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <Stat k="Roof area" v={`${fmtSqft(sqft)} sq ft`} />
            <Stat k="Squares" v={fmtSquares(Number(m.squares))} />
            <Stat k={`With ${Number(m.waste_pct)}% waste`} v={fmtSquares(Number(m.squares_waste))} />
            <Stat k="Pitch" v={fmtPitch(Number(m.pitch_degrees))} />
            <Stat k="Roof faces" v={String(m.facets)} />
            <Stat k="Flat area" v={`${m.flat_pct}%`} />
            <Stat k="Photo date" v={m.imagery_date ?? "—"} />
            <Stat k="Measured" v={new Date(m.created_at).toLocaleDateString()} />
          </div>
          <Button size="sm" variant="ghost" className="mt-2" aria-expanded={open} onClick={() => { setOpen((o) => !o); setFull(false); }}>
            {open ? "Collapse report" : "View full measurement report"} <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </Button>
          {open && report}
        </>
      )}
    </Card>
  );
}

const Stat = ({ k, v }: { k: string; v: string }) => <div className="rounded-md bg-muted p-2"><p className="text-xs text-muted-foreground">{k}</p><p className="font-semibold">{v}</p></div>;
