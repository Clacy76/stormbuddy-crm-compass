import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, Download, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { saveExteriorMeasurement } from "@/lib/exterior.functions";
import { structureFootprints, type ReportPlane } from "@/lib/structure-footprint";
import { solarEstimate, type ExteriorKind } from "@/lib/exterior-math";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CollapseSection } from "@/components/app/CollapseSection";
import { Input } from "@/components/ui/input";
import type { Tables } from "@/integrations/supabase/types";

type Row = Tables<"exterior_measurements">;
type Roof = Pick<Tables<"roof_measurements">, "id" | "segments" | "ground_sqft" | "pitch_degrees" | "solar" | "created_at" | "provider">;
const KIND_LABEL: Record<ExteriorKind, string> = { siding: "Siding", wall: "Walls from photos", roof_lines: "Eaves · rakes · ridge · hips · valleys", solar: "Solar" };
const f = (n: unknown, d = 0) => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d }) : "—");
const N = ({ label, v, set, step = 1 }: { label: string; v: number; set: (n: number) => void; step?: number }) => (
  <label className="text-xs text-muted-foreground">{label}<Input type="number" step={step} value={Number.isFinite(v) ? v : ""} onChange={(e) => set(Number(e.target.value))} className="mt-1 h-8" /></label>
);

/** Siding, wall, roof-line and solar measurements for one lead, per structure. Same formulas as Buddy Scope. */
export function ExteriorMeasure({ companyId, leadId, address, canEdit }: { companyId: string; leadId: string; address: string; canEdit: boolean }) {
  const save = useServerFn(saveExteriorMeasurement);
  const [roof, setRoof] = useState<Roof | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [kind, setKind] = useState<ExteriorKind>("siding");
  const [structure, setStructure] = useState("Main house");
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = async () => {
    const [r, e] = await Promise.all([
      supabase.from("roof_measurements").select("id,segments,ground_sqft,pitch_degrees,solar,created_at,provider").eq("company_id", companyId).eq("lead_rec_id", leadId).eq("status", "done").order("created_at", { ascending: false }).limit(1),
      supabase.from("exterior_measurements").select("*").eq("company_id", companyId).eq("lead_rec_id", leadId).order("created_at", { ascending: false }),
    ]);
    setRoof(r.data?.[0] ?? null); setRows(e.data ?? []); setLoaded(true);
  };
  useEffect(() => { void load(); }, [companyId, leadId]);

  const feet = useMemo(() => roof ? structureFootprints((Array.isArray(roof.segments) ? roof.segments : []) as unknown as ReportPlane[], roof.ground_sqft ? Number(roof.ground_sqft) : null, roof.pitch_degrees ? Number(roof.pitch_degrees) : null) : [], [roof]);
  const structures = useMemo(() => [...new Set([...feet.map((s) => s.structure), ...rows.map((r) => r.structure), "Main house"])], [feet, rows]);
  const fp = feet.find((s) => s.structure === structure);
  const solar = roof?.solar as { kwh?: number[]; panelWatts?: number | null; sunHoursPerYear?: number | null } | null;
  const kwh = Array.isArray(solar?.kwh) ? solar!.kwh : [];

  // Form state (prefilled from the structure's footprint when available, always editable).
  const [sd, setSd] = useState({ perimeterFt: 0, wallHeightFt: 9, stories: 1, gables: 2, gableWidthFt: 0, rise: 6, openingsPct: 12, wastePct: 10 });
  const [walls, setWalls] = useState([{ label: "Front", wallWidthFt: 0, wallHeightFt: 9, gableHeightFt: 0, openingsSqft: 0 }]);
  const [rl, setRl] = useState({ long: 0, short: 0, rise: 6, style: "gable" as "gable" | "hip", wings: [] as number[] });
  const [so, setSo] = useState({ panels: 0, panelWatts: 400, pricePerWatt: 3, monthlyBill: 150, ratePerKwh: 0.15 });
  useEffect(() => {
    const r = fp ? Math.round(fp.rise * 10) / 10 : 6;
    setSd((x) => ({ ...x, perimeterFt: fp ? Math.round(fp.perimeterFt) : 0, gableWidthFt: fp ? Math.round(fp.short) : 0, rise: r }));
    setRl((x) => ({ ...x, long: fp ? Math.round(fp.long) : 0, short: fp ? Math.round(fp.short) : 0, rise: r }));
  }, [fp?.structure, fp?.perimeterFt]);
  useEffect(() => { const n = Math.min(kwh.length, 20); setSo((x) => ({ ...x, panels: n, panelWatts: solar?.panelWatts ?? 400 })); window.dispatchEvent(new CustomEvent("solar-panel-count", { detail: n })); }, [kwh.length]);
  useEffect(() => {
    const on = (e: Event) => { const n = (e as CustomEvent<number>).detail; if (Number.isFinite(n)) setSo((x) => (x.panels === n ? x : { ...x, panels: n })); };
    window.addEventListener("solar-panel-count", on);
    return () => window.removeEventListener("solar-panel-count", on);
  }, []);

  const source = (k: ExteriorKind) => k === "wall" ? "Wall sizes entered from site photos / tape" : k === "solar" ? "Google Solar API per-panel yield + user pricing" : fp ? (fp.basis === "traced" ? "Outline traced on the map" : "Google footprint area, rectangle assumption") : "Entered by user";
  const submit = async () => {
    const inputs: Record<string, unknown> = kind === "siding" ? { ...sd, wallHeightFt: sd.stories * sd.wallHeightFt } : kind === "wall" ? { walls } : kind === "roof_lines" ? rl : so;
    setBusy(true);
    try {
      const row = await save({ data: { companyId, leadRecId: leadId, roofMeasurementId: roof?.id ?? null, structure, kind, source: source(kind), inputs } });
      setRows((p) => [row, ...p]); window.dispatchEvent(new Event("exterior-measurements-changed")); toast.success(`${KIND_LABEL[kind]} saved for ${structure}`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save"); }
    finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    const { error } = await supabase.from("exterior_measurements").delete().eq("id", id);
    if (error) toast.error(error.message); else { setRows((p) => p.filter((r) => r.id !== id)); window.dispatchEvent(new Event("exterior-measurements-changed")); }
  };
  const print = () => {
    const el = document.getElementById("exterior-report"); if (!el) return;
    el.classList.add("printing"); const done = () => { el.classList.remove("printing"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); window.print();
  };
  const preview = kind === "solar" && kwh.length ? solarEstimate({ ...so, panelKwhDc: kwh }) : null;

  return (
    <Card className="p-4">
      <details open className="group">
      <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-2 [&::-webkit-details-marker]:hidden">
        <div>
          <h3 className="font-display text-base font-bold text-ink"><ChevronDown className="mr-1 inline h-4 w-4 transition-transform group-open:rotate-180" />More measurements · siding, walls, roof lines, solar</h3>
          <p className="text-xs text-muted-foreground">Click the title to show or hide. Same formulas as Buddy Scope. Pick a building, choose a measurement, check the numbers, then save.</p>
        </div>
        {rows.length > 0 && <Button size="sm" variant="outline" onClick={(e) => { e.preventDefault(); print(); }}><Download className="h-4 w-4" /> Print / Save as PDF</Button>}
      </summary>

      {canEdit && <CollapseSection title="Measurement editor" className="mt-3"><div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold">Building</span>
          {structures.map((s) => <Button key={s} size="sm" variant={s === structure ? "default" : "outline"} onClick={() => setStructure(s)}>{s}</Button>)}
          <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Add: Detached garage" className="h-8 w-44" aria-label="New building name" />
          <Button size="sm" variant="ghost" disabled={!custom.trim()} onClick={() => { setStructure(custom.trim().slice(0, 60)); setCustom(""); }}><Plus className="h-4 w-4" /> Add</Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {fp ? fp.basis === "traced" ? `Footprint from the outline traced on the map: ${f(fp.groundSqft)} sq ft ground, ${f(fp.perimeterFt)} ft of wall.` : `No traced outline — wall length estimated from Google's ${f(fp.groundSqft)} sq ft footprint assuming a 1.5:1 rectangle. Trace the roof for exact walls.`
            : loaded && !roof ? "No roof report for this lead yet, so nothing is prefilled. Measure the roof above or enter sizes yourself." : `No outline for "${structure}". Enter its sizes yourself, or trace it on the map in the roof report and label it "${structure}".`}
        </p>
        <div className="flex flex-wrap gap-2">{(Object.keys(KIND_LABEL) as ExteriorKind[]).map((k) => <Button key={k} size="sm" variant={k === kind ? "default" : "outline"} onClick={() => setKind(k)}>{KIND_LABEL[k]}</Button>)}</div>

        {kind === "siding" && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <N label="Wall length (ft)" v={sd.perimeterFt} set={(n) => setSd({ ...sd, perimeterFt: n })} />
          <N label="Stories" v={sd.stories} set={(n) => setSd({ ...sd, stories: n })} />
          <N label="Story height (ft)" v={sd.wallHeightFt} set={(n) => setSd({ ...sd, wallHeightFt: n })} />
          <N label="Gable ends" v={sd.gables} set={(n) => setSd({ ...sd, gables: n })} />
          <N label="Gable width (ft)" v={sd.gableWidthFt} set={(n) => setSd({ ...sd, gableWidthFt: n })} />
          <N label="Pitch (x/12)" v={sd.rise} step={0.5} set={(n) => setSd({ ...sd, rise: n })} />
          <N label="Windows & doors (%)" v={sd.openingsPct} set={(n) => setSd({ ...sd, openingsPct: n })} />
          <N label="Waste (%)" v={sd.wastePct} set={(n) => setSd({ ...sd, wastePct: n })} />
        </div>}

        {kind === "wall" && <div className="space-y-2">
          {walls.map((w, i) => <div key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-6">
            <label className="text-xs text-muted-foreground">Wall<Input value={w.label} onChange={(e) => setWalls(walls.map((x, k) => k === i ? { ...x, label: e.target.value } : x))} className="mt-1 h-8" /></label>
            <N label="Width (ft)" v={w.wallWidthFt} set={(n) => setWalls(walls.map((x, k) => k === i ? { ...x, wallWidthFt: n } : x))} />
            <N label="Height (ft)" v={w.wallHeightFt} set={(n) => setWalls(walls.map((x, k) => k === i ? { ...x, wallHeightFt: n } : x))} />
            <N label="Gable peak (ft)" v={w.gableHeightFt} set={(n) => setWalls(walls.map((x, k) => k === i ? { ...x, gableHeightFt: n } : x))} />
            <N label="Openings (sq ft)" v={w.openingsSqft} set={(n) => setWalls(walls.map((x, k) => k === i ? { ...x, openingsSqft: n } : x))} />
            <Button size="sm" variant="ghost" disabled={walls.length === 1} onClick={() => setWalls(walls.filter((_, k) => k !== i))} aria-label="Remove wall"><Trash2 className="h-4 w-4" /></Button>
          </div>)}
          <Button size="sm" variant="outline" onClick={() => setWalls([...walls, { label: `Wall ${walls.length + 1}`, wallWidthFt: 0, wallHeightFt: 9, gableHeightFt: 0, openingsSqft: 0 }])}><Plus className="h-4 w-4" /> Add wall</Button>
          <p className="text-xs text-muted-foreground">Measure each wall on site or from a photo with a known size in it. Save and mark up the photos under Photos → Damage or Before.</p>
        </div>}

        {kind === "roof_lines" && <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <N label="Length (ft)" v={rl.long} set={(n) => setRl({ ...rl, long: n })} />
          <N label="Width (ft)" v={rl.short} set={(n) => setRl({ ...rl, short: n })} />
          <N label="Pitch (x/12)" v={rl.rise} step={0.5} set={(n) => setRl({ ...rl, rise: n })} />
          <label className="text-xs text-muted-foreground">Roof style<select className="mt-1 h-8 w-full rounded-md border bg-background px-2 text-sm" value={rl.style} onChange={(e) => setRl({ ...rl, style: e.target.value as "gable" | "hip" })}><option value="gable">Gable</option><option value="hip">Hip</option></select></label>
          <label className="text-xs text-muted-foreground">Wing widths for valleys (ft, comma-separated)<Input value={rl.wings.join(", ")} onChange={(e) => setRl({ ...rl, wings: e.target.value.split(",").map((x) => Number(x.trim())).filter((x) => x > 0) })} className="mt-1 h-8" /></label>
          <p className="col-span-full text-xs text-muted-foreground">Simple gable/hip model over a rectangle; each wing adds two valleys. Complex roofs need a field check.</p>
        </div>}

        {kind === "solar" && (kwh.length ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <N label={`Panels (max ${kwh.length})`} v={so.panels} set={(n) => { setSo({ ...so, panels: n }); window.dispatchEvent(new CustomEvent("solar-panel-count", { detail: n })); }} />
          <N label="Panel watts" v={so.panelWatts} set={(n) => setSo({ ...so, panelWatts: n })} />
          <N label="Price per watt ($)" v={so.pricePerWatt} step={0.05} set={(n) => setSo({ ...so, pricePerWatt: n })} />
          <N label="Monthly bill ($)" v={so.monthlyBill} set={(n) => setSo({ ...so, monthlyBill: n })} />
          <N label="Power rate ($/kWh)" v={so.ratePerKwh} step={0.01} set={(n) => setSo({ ...so, ratePerKwh: n })} />
          {preview && <p className="col-span-full text-xs">Preview: {f(preview.systemKw, 1)} kW · {f(preview.yearlyKwh)} kWh/yr · ${f(preview.cost)} · covers {f(preview.offsetPct)}% of use</p>}
        </div> : <p className="text-sm text-muted-foreground">{roof ? "This roof report has no Google solar panel data (older report or Google has none for this roof). Re-measure the roof to try again." : "Measure the roof first — solar uses Google's per-panel sunlight data for this roof."}</p>)}

        <Button size="sm" onClick={submit} disabled={busy || (kind === "solar" && !kwh.length)}>{busy ? "Saving…" : `Save ${KIND_LABEL[kind].toLowerCase()} for ${structure}`}</Button>
      </div></CollapseSection>}

      <CollapseSection title="Saved exterior report" className="mt-4"><div id="exterior-report" className="mt-4 space-y-3 border-t pt-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">StormBuddy · Exterior Measurement Report</p>
          <p className="text-sm font-semibold text-ink">{address}</p>
        </div>
        {!rows.length && <p className="text-sm text-muted-foreground">No siding, wall, roof-line or solar measurements saved for this lead yet.</p>}
        {[...new Set(rows.map((r) => r.structure))].map((s) => <CollapseSection key={s} title={s} className="space-y-2">
          {rows.filter((r) => r.structure === s).map((r) => <Saved key={r.id} r={r} canEdit={canEdit} onDelete={() => remove(r.id)} />)}
        </CollapseSection>)}
        <p className="text-[11px] text-muted-foreground">Estimates from aerial data, map tracing and entered sizes — not a survey. Verify on site before ordering materials or signing contracts. Solar figures are planning estimates (15% system losses, 0.5%/yr degradation, 3%/yr rate rise) and are not a guarantee of savings.</p>
      </div></CollapseSection>
      </details>
    </Card>
  );
}

function Saved({ r, canEdit, onDelete }: { r: Row; canEdit: boolean; onDelete: () => void }) {
  const x = r.results as any;
  const lines: [string, string][] = r.kind === "siding" ? [["Siding", `${f(x.sqft)} sq ft`], ["Squares", f(x.squares, 2)], ["With waste", f(x.squaresWithWaste, 2)]]
    : r.kind === "wall" ? [...(x.walls ?? []).map((w: any) => [w.label, `${f(w.sqft)} sq ft`] as [string, string]), ["Total", `${f(x.sqft)} sq ft · ${f(x.squares, 2)} sq`]]
    : r.kind === "roof_lines" ? [["Eaves", `${f(x.eaves)} ft`], ["Rakes", `${f(x.rakes)} ft`], ["Ridge", `${f(x.ridge)} ft`], ["Hips", `${f(x.hips)} ft`], ["Valleys", `${f(x.valleys)} ft`], ["Drip edge", `${f(x.dripEdge)} ft`], ["Starter", `${f(x.starter)} ft`], ["Ridge cap", `${f(x.ridgeCap)} ft`]]
    : [["System", `${f(x.systemKw, 1)} kW`], ["Yearly output", `${f(x.yearlyKwh)} kWh`], ["Cost", `$${f(x.cost)}`], ["Savings / yr", `$${f(x.yearlySavings)}`], ["Covers", `${f(x.offsetPct)}% of use`], ["Payback", x.paybackYears == null ? "No payback" : `${f(x.paybackYears, 1)} yrs`], ["Fit", x.fit?.label ?? "—"]];
  return (
    <CollapseSection title={KIND_LABEL[r.kind as ExteriorKind]} className="rounded-md border p-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        
        <div className="flex items-center gap-2"><span className="text-[11px] text-muted-foreground">{new Date(r.created_at).toLocaleDateString()} · {r.source}</span>{canEdit && <Button size="sm" variant="ghost" className="no-print h-7" onClick={onDelete} aria-label="Delete measurement"><Trash2 className="h-3.5 w-3.5" /></Button>}</div>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 sm:grid-cols-4">{lines.map(([k, v]) => <p key={k}><span className="text-muted-foreground">{k}:</span> {v}</p>)}</div>
    </CollapseSection>
  );
}
