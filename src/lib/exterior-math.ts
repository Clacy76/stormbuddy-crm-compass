// Exterior measurement math copied verbatim from Buddy Scope (src/lib/roof.ts) so both products return identical numbers.
// Keep in sync with Buddy Scope; tests in exterior-math.test.ts mirror Buddy Scope roof.test.ts.
import { pitchMultiplier } from "./roof-math";
type LatLng = { lat: number; lng: number };
const M_PER_FT = 0.3048;

/** Perimeter in feet of a lat/lng polygon (closed). */
export function polygonPerimeterFt(points: LatLng[]): number {
  if (points.length < 3) return 0;
  const R = 6378137;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    const lat0 = ((a.lat + b.lat) / 2) * (Math.PI / 180);
    const dx = (((b.lng - a.lng) * Math.PI) / 180) * Math.cos(lat0) * R;
    const dy = (((b.lat - a.lat) * Math.PI) / 180) * R;
    sum += Math.hypot(dx, dy);
  }
  return sum / M_PER_FT;
}

/** Estimate footprint perimeter (ft) from area (sq ft), assuming a 1.5:1 rectangle. */
export function perimeterFromAreaFt(sqft: number): { perimeter: number; shortSide: number } {
  const w = Math.sqrt(sqft / 1.5);
  return { perimeter: 5 * w, shortSide: w };
}

/** Area of one gable triangle (sq ft) of given width and roof pitch X/12. */
export function gableAreaSqft(widthFt: number, rise: number): number {
  const h = (widthFt / 2) * (rise / 12);
  return (widthFt * h) / 2;
}

export function sidingSqft(opts: {
  perimeterFt: number;
  wallHeightFt: number;
  gables: number;
  gableWidthFt: number;
  rise: number;
  openingsPct: number;
}): number {
  const walls = opts.perimeterFt * opts.wallHeightFt;
  const gables = opts.gables * gableAreaSqft(opts.gableWidthFt, opts.rise);
  return (walls + gables) * (1 - opts.openingsPct / 100);
}

/** Solar economics for a given number of panels. */
export function solarEstimate(opts: {
  panelKwhDc: number[]; // yearly DC kWh per panel, best first
  panels: number;
  panelWatts: number;
  pricePerWatt: number;
  monthlyBill: number;
  ratePerKwh: number;
}) {
  const n = Math.max(0, Math.min(opts.panels, opts.panelKwhDc.length));
  const dc = opts.panelKwhDc.slice(0, n).reduce((s, x) => s + x, 0);
  const yearlyKwh = dc * 0.85; // DC→AC losses
  const systemKw = (n * opts.panelWatts) / 1000;
  const cost = n * opts.panelWatts * opts.pricePerWatt;
  const usageKwh = opts.ratePerKwh > 0 ? (opts.monthlyBill * 12) / opts.ratePerKwh : 0;
  const yearlySavings = Math.min(yearlyKwh, usageKwh) * opts.ratePerKwh;
  const offsetPct = usageKwh > 0 ? Math.min(100, (yearlyKwh / usageKwh) * 100) : 0;
  const paybackYears = yearlySavings > 0 ? cost / yearlySavings : Infinity;
  let savings20 = 0;
  for (let y = 0; y < 20; y++) savings20 += yearlySavings * 0.995 ** y * 1.03 ** y; // degradation, rate rise
  return { systemKw, yearlyKwh, cost, yearlySavings, offsetPct, paybackYears, savings20: savings20 - cost };
}

/** Siding area (sq ft) of one wall measured from a photo: rectangle + gable triangle − openings. */
export function wallSidingSqft(w: { wallWidthFt: number; wallHeightFt: number; gableHeightFt: number; openingsSqft: number }): number {
  const gross = w.wallWidthFt * w.wallHeightFt + (w.wallWidthFt * w.gableHeightFt) / 2;
  return Math.max(0, gross - w.openingsSqft);
}

/** Rectangle (long, short) with the given footprint area and perimeter; falls back to 1.5:1. */
export function footprintDims(areaSqft: number, perimeterFt: number): { long: number; short: number } {
  const half = perimeterFt / 2;
  const disc = half * half - 4 * areaSqft;
  if (perimeterFt > 0 && disc >= 0) {
    const r = Math.sqrt(disc);
    return { long: (half + r) / 2, short: (half - r) / 2 };
  }
  const short = Math.sqrt(areaSqft / 1.5);
  return { long: short * 1.5, short };
}

/** Linear roof lines (ft) for a simple gable or hip roof over an L×W footprint at pitch X/12. */
export function roofLines(o: { long: number; short: number; rise: number; style: "gable" | "hip" }) {
  const { long: L, short: W, rise } = o;
  const run = W / 2;
  const pm = pitchMultiplier(rise);
  if (o.style === "gable") {
    const eaves = 2 * L, rakes = 4 * run * pm, ridge = L;
    return { eaves, rakes, ridge, hips: 0, dripEdge: eaves + rakes, starter: eaves, ridgeCap: ridge };
  }
  const hip = Math.sqrt(2 * run * run + (run * rise / 12) ** 2);
  const eaves = 2 * (L + W), ridge = Math.max(0, L - W), hips = 4 * hip;
  return { eaves, rakes: 0, ridge, hips, dripEdge: eaves, starter: eaves, ridgeCap: ridge + hips };
}

/** True length (ft) of one valley where a wing of the given width meets the main roof at the same pitch. */
export function valleyLengthFt(wingWidthFt: number, rise: number): number {
  const run = wingWidthFt / 2;
  return Math.sqrt(2 * run * run + (run * rise / 12) ** 2);
}

export type SolarFit = { level: "good" | "maybe" | "poor"; label: string; reasons: string[] };

/** Does this customer really need solar? Based on bill, rate, payback and how much of their use the roof can cover. */
export function solarQualification(o: { monthlyBill: number; ratePerKwh: number; paybackYears: number; maxOffsetPct: number }): SolarFit {
  const reasons: string[] = [];
  let score = 0;
  if (o.monthlyBill >= 150) { score += 2; reasons.push(`High bill ($${Math.round(o.monthlyBill)}/mo)`); }
  else if (o.monthlyBill >= 80) { score += 1; reasons.push(`Moderate bill ($${Math.round(o.monthlyBill)}/mo)`); }
  else reasons.push(`Low bill ($${Math.round(o.monthlyBill)}/mo) — little to save`);
  if (o.ratePerKwh >= 0.15) { score += 1; reasons.push(`Pricey power ($${o.ratePerKwh.toFixed(2)}/kWh)`); }
  else if (o.ratePerKwh < 0.1) { score -= 1; reasons.push(`Cheap power ($${o.ratePerKwh.toFixed(2)}/kWh)`); }
  if (o.paybackYears <= 10) { score += 2; reasons.push(`Pays for itself in ~${Math.round(o.paybackYears)} yrs`); }
  else if (o.paybackYears <= 15) { score += 1; reasons.push(`Payback ~${Math.round(o.paybackYears)} yrs`); }
  else reasons.push(Number.isFinite(o.paybackYears) ? `Slow payback (~${Math.round(o.paybackYears)} yrs)` : "No payback");
  if (o.maxOffsetPct >= 70) { score += 1; reasons.push(`Roof can cover ${Math.round(o.maxOffsetPct)}% of their use`); }
  else reasons.push(`Roof covers only ${Math.round(o.maxOffsetPct)}% of their use`);
  const level = score >= 5 ? "good" : score >= 3 ? "maybe" : "poor";
  const label = level === "good" ? "Good fit for solar" : level === "maybe" ? "Possible fit — review numbers" : "Not a strong fit";
  return { level, label, reasons };
}

// ---- CRM wrapper: validated inputs -> results, run on the server before saving ----
export type ExteriorKind = "siding" | "wall" | "roof_lines" | "solar";
const num = (v: unknown, min: number, max: number, name: string) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${name} must be between ${min} and ${max}`);
  return n;
};

/** Validates user inputs for one measurement type and returns { inputs, results }. Never invents data: every result derives from the inputs. */
export function computeExterior(kind: ExteriorKind, raw: any, solarKwh?: number[] | null) {
  if (kind === "siding") {
    const i = { perimeterFt: num(raw.perimeterFt, 1, 5000, "Wall length"), wallHeightFt: num(raw.wallHeightFt, 1, 80, "Wall height"), gables: Math.round(num(raw.gables, 0, 20, "Gables")), gableWidthFt: num(raw.gableWidthFt, 0, 500, "Gable width"), rise: num(raw.rise, 0, 24, "Pitch"), openingsPct: num(raw.openingsPct, 0, 60, "Openings"), wastePct: num(raw.wastePct ?? 10, 0, 30, "Waste") };
    const sqft = sidingSqft(i);
    return { inputs: i, results: { sqft, squares: sqft / 100, squaresWithWaste: (sqft / 100) * (1 + i.wastePct / 100) } };
  }
  if (kind === "wall") {
    const walls = (Array.isArray(raw.walls) ? raw.walls : []).slice(0, 40).map((w: any, k: number) => ({ label: String(w?.label ?? `Wall ${k + 1}`).slice(0, 60), wallWidthFt: num(w?.wallWidthFt, 1, 500, "Wall width"), wallHeightFt: num(w?.wallHeightFt, 1, 80, "Wall height"), gableHeightFt: num(w?.gableHeightFt ?? 0, 0, 60, "Gable height"), openingsSqft: num(w?.openingsSqft ?? 0, 0, 20000, "Openings") }));
    if (!walls.length) throw new Error("Add at least one wall");
    const per = walls.map((w: any) => ({ label: w.label, sqft: wallSidingSqft(w) }));
    const sqft = per.reduce((s: number, w: any) => s + w.sqft, 0);
    return { inputs: { walls }, results: { walls: per, sqft, squares: sqft / 100 } };
  }
  if (kind === "roof_lines") {
    const style = raw.style === "hip" ? "hip" : "gable";
    const i = { long: num(raw.long, 1, 1000, "Length"), short: num(raw.short, 1, 1000, "Width"), rise: num(raw.rise, 0, 24, "Pitch"), style, wings: (Array.isArray(raw.wings) ? raw.wings : []).slice(0, 10).map((w: unknown) => num(w, 1, 500, "Wing width")) } as const;
    const lines = roofLines({ long: Math.max(i.long, i.short), short: Math.min(i.long, i.short), rise: i.rise, style });
    const valleys = i.wings.reduce((s: number, w: number) => s + 2 * valleyLengthFt(w, i.rise), 0);
    return { inputs: i, results: { ...lines, valleys } };
  }
  if (!solarKwh?.length) throw new Error("No solar panel data for this roof");
  const i = { panels: Math.round(num(raw.panels, 1, solarKwh.length, "Panels")), panelWatts: num(raw.panelWatts, 100, 800, "Panel watts"), pricePerWatt: num(raw.pricePerWatt, 0.5, 10, "Price per watt"), monthlyBill: num(raw.monthlyBill, 0, 5000, "Monthly bill"), ratePerKwh: num(raw.ratePerKwh, 0.01, 2, "Rate") };
  const e = solarEstimate({ ...i, panelKwhDc: solarKwh });
  const maxOffset = solarEstimate({ ...i, panels: solarKwh.length, panelKwhDc: solarKwh }).offsetPct;
  const fit = solarQualification({ monthlyBill: i.monthlyBill, ratePerKwh: i.ratePerKwh, paybackYears: e.paybackYears, maxOffsetPct: maxOffset });
  return { inputs: i, results: { ...e, paybackYears: Number.isFinite(e.paybackYears) ? e.paybackYears : null, fit } };
}
