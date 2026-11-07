// Exterior measurement math copied verbatim from Buddy Scope (src/lib/roof.ts) so both products return identical numbers.
// Keep in sync with Buddy Scope; tests in exterior-math.test.ts mirror Buddy Scope roof.test.ts.
import { pitchMultiplier } from "./roof-math";
type LatLng = { lat: number; lng: number };
const M_PER_FT = 0.3048;

// ---- CRM wrapper: validated inputs -> results, run on the server before saving ----
export type ExteriorKind = "siding" | "wall" | "roof_lines" | "solar";
const num = (v: unknown, min: number, max: number, name: string) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${name} must be between ${min} and ${max}`);
  return n;
};

/** Validates user inputs for one measurement type and returns { inputs, results }. Never invents data: every result derives from the inputs. */
export function computeExterior(kind: ExteriorKind, raw: Record<string, unknown>, solarKwh?: number[] | null) {
  if (kind === "siding") {
    const i = { perimeterFt: num(raw.perimeterFt, 1, 5000, "Wall length"), wallHeightFt: num(raw.wallHeightFt, 1, 80, "Wall height"), gables: Math.round(num(raw.gables, 0, 20, "Gables")), gableWidthFt: num(raw.gableWidthFt, 0, 500, "Gable width"), rise: num(raw.rise, 0, 24, "Pitch"), openingsPct: num(raw.openingsPct, 0, 60, "Openings"), wastePct: num(raw.wastePct ?? 10, 0, 30, "Waste") };
    const sqft = sidingSqft(i);
    return { inputs: i, results: { sqft, squares: sqft / 100, squaresWithWaste: (sqft / 100) * (1 + i.wastePct / 100) } };
  }
  if (kind === "wall") {
    const walls = (Array.isArray(raw.walls) ? raw.walls : []).slice(0, 40).map((w: Record<string, unknown>, k: number) => ({ label: String(w?.label ?? `Wall ${k + 1}`).slice(0, 60), wallWidthFt: num(w?.wallWidthFt, 1, 500, "Wall width"), wallHeightFt: num(w?.wallHeightFt, 1, 80, "Wall height"), gableHeightFt: num(w?.gableHeightFt ?? 0, 0, 60, "Gable height"), openingsSqft: num(w?.openingsSqft ?? 0, 0, 20000, "Openings") }));
    if (!walls.length) throw new Error("Add at least one wall");
    const per = walls.map((w) => ({ label: w.label, sqft: wallSidingSqft(w) }));
    const sqft = per.reduce((s, w) => s + w.sqft, 0);
    return { inputs: { walls }, results: { walls: per, sqft, squares: sqft / 100 } };
  }
  if (kind === "roof_lines") {
    const style = raw.style === "hip" ? "hip" : "gable";
    const i = { long: num(raw.long, 1, 1000, "Length"), short: num(raw.short, 1, 1000, "Width"), rise: num(raw.rise, 0, 24, "Pitch"), style, wings: (Array.isArray(raw.wings) ? raw.wings : []).slice(0, 10).map((w) => num(w, 1, 500, "Wing width")) } as const;
    const lines = roofLines({ long: Math.max(i.long, i.short), short: Math.min(i.long, i.short), rise: i.rise, style });
    const valleys = i.wings.reduce((s, w) => s + 2 * valleyLengthFt(w, i.rise), 0);
    return { inputs: i, results: { ...lines, valleys } };
  }
  if (!solarKwh?.length) throw new Error("No solar panel data for this roof");
  const i = { panels: Math.round(num(raw.panels, 1, solarKwh.length, "Panels")), panelWatts: num(raw.panelWatts, 100, 800, "Panel watts"), pricePerWatt: num(raw.pricePerWatt, 0.5, 10, "Price per watt"), monthlyBill: num(raw.monthlyBill, 0, 5000, "Monthly bill"), ratePerKwh: num(raw.ratePerKwh, 0.01, 2, "Rate") };
  const e = solarEstimate({ ...i, panelKwhDc: solarKwh });
  const maxOffset = solarEstimate({ ...i, panels: solarKwh.length, panelKwhDc: solarKwh }).offsetPct;
  const fit = solarQualification({ monthlyBill: i.monthlyBill, ratePerKwh: i.ratePerKwh, paybackYears: e.paybackYears, maxOffsetPct: maxOffset });
  return { inputs: i, results: { ...e, paybackYears: Number.isFinite(e.paybackYears) ? e.paybackYears : null, fit } };
}
