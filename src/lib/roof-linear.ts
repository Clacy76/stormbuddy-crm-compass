// Linear roof lengths shown in the lead roof report.
// Google's roof data returns plane areas/pitches only — never edge lengths. Buddy Scope's lengths come from its
// roof-lines calculator (footprint + pitch + gable/hip + valley wings), saved per structure as exterior_measurements
// kind "roof_lines". This module also exposes the explicitly labeled equivalent-rectangle auto estimate.
// Classified georeferenced edge geometry is handled separately by roof-edges.ts.
import { structureFootprints, type ReportPlane } from "./structure-footprint";
import { roofLines } from "./exterior-math";

export const LINEAR_FIELDS = [
  ["ridge", "Ridge"], ["hips", "Hips"], ["valleys", "Valleys"], ["eaves", "Eaves"], ["rakes", "Rakes"],
  ["dripEdge", "Drip edge"], ["starter", "Starter"], ["ridgeCap", "Ridge cap"],
] as const;
export type LinearKey = (typeof LINEAR_FIELDS)[number][0];
export type LinearStatus = "calculated" | "auto_estimate" | "not_calculated";

export interface SavedRoofLinesRow { id: string; structure: string; kind: string; created_at: string; roof_measurement_id?: string | null; inputs: unknown; results: unknown }
export interface StructureLinear {
  structure: string;
  status: LinearStatus;
  /** Feet, only for fields the saved calculation returned as finite numbers. */
  values: Partial<Record<LinearKey, number>>;
  style?: "gable" | "hip";
  savedAt?: string;
  /** True when the saved lines were calculated against an older roof report than the one shown. */
  stale?: boolean;
  /** Outer wall line of the traced outline (ft); measured geometry, not a roof-line estimate. */
  perimeterFt?: number;
  perimeterBasis?: "traced" | "estimated";
  /** Inputs the auto estimate used (same defaults Buddy Scope opens with), so it can be saved without retyping. */
  autoInputs?: { long: number; short: number; rise: number; style: "gable" | "hip"; wings: number[] };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);

/** Latest saved roof-lines calculation per structure, plus each structure the roof report knows about. Structures never merge. */
export function linearByStructure(rows: SavedRoofLinesRow[], planes: ReportPlane[], groundSqft: number | null, pitchDeg: number | null, reportId?: string | null, styles: Record<string, "gable" | "hip"> = {}): StructureLinear[] {
  const feet = structureFootprints(planes, groundSqft, pitchDeg);
  const lines = rows.filter((r) => r.kind === "roof_lines").sort((a, b) => b.created_at.localeCompare(a.created_at));
  const names = [...new Set([...feet.map((f) => f.structure), ...lines.map((r) => r.structure)])];
  if (!names.length) names.push("Main house");
  return names.map((structure) => {
    const fp = feet.find((f) => f.structure === structure);
    const row = lines.find((r) => r.structure === structure);
    const base: StructureLinear = { structure, status: "not_calculated", values: {}, ...(fp ? { perimeterFt: fp.perimeterFt, perimeterBasis: fp.basis } : {}) };
    if (!row) {
      // Buddy Scope parity: its roof-lines card computes lines live from the outline + pitch with the chosen roof style.
      // Valleys stay uncomputed until valley wings are entered (Buddy Scope's default is 0 valleys, which we don't present as a measured 0).
      if (!fp || fp.long <= 0 || fp.short <= 0) return base;
      const style = styles[structure] ?? "gable";
      const autoInputs = { long: Math.round(fp.long), short: Math.round(fp.short), rise: Math.round(fp.rise * 10) / 10, style, wings: [] as number[] };
      const l = roofLines({ long: Math.max(autoInputs.long, autoInputs.short), short: Math.min(autoInputs.long, autoInputs.short), rise: autoInputs.rise, style });
      const values: Partial<Record<LinearKey, number>> = { ...l };
      return { ...base, status: "auto_estimate", values, style, autoInputs };
    }
    const res = (row.results ?? {}) as Record<string, unknown>;
    const values: Partial<Record<LinearKey, number>> = {};
    for (const [k] of LINEAR_FIELDS) { const v = num(res[k]); if (v !== undefined) values[k] = v; }
    const style = (row.inputs as { style?: string } | null)?.style === "hip" ? "hip" : "gable";
    return { ...base, status: "calculated", values, style, savedAt: row.created_at, stale: !!reportId && !!row.roof_measurement_id && row.roof_measurement_id !== reportId };
  });
}
