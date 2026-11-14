// Per-structure footprint (ground area, outer wall length, pitch) from a saved roof report.
// Traced facets are unioned first so shared ridge/valley edges never count as wall length.
import polygonClipping, { type Polygon } from "polygon-clipping";
import { avgPitchDegrees, footprintM2, risePer12, sqftFromM2, type LatLng } from "./roof-math";
import { footprintDims, polygonPerimeterFt } from "./exterior-math";

export interface ReportPlane { path?: LatLng[]; structure?: string; included?: boolean; source?: string; pitchDegrees: number; areaM2: number; groundAreaM2: number }
export interface StructureFootprint {
  structure: string;
  groundSqft: number;
  perimeterFt: number;
  long: number;
  short: number;
  rise: number;
  /** traced = outline drawn on the map; estimated = Google footprint area with a rectangle assumption. */
  basis: "traced" | "estimated";
}

export function structureFootprints(planes: ReportPlane[], groundSqft: number | null, pitchDegrees: number | null): StructureFootprint[] {
  const traced = planes.filter((p) => p.path && p.path.length >= 3 && p.included !== false && p.source !== "google-seeded");
  if (traced.length) {
    const names = [...new Set(traced.map((p) => p.structure ?? "Main house"))];
    return names.map((name) => {
      const mine = traced.filter((p) => (p.structure ?? "Main house") === name);
      const polys: Polygon[] = mine.map((p) => [p.path!.map((v) => [v.lng, v.lat] as [number, number])]);
      const union = polygonClipping.union(polys[0]!, ...polys.slice(1));
      let m2 = 0, per = 0;
      for (const poly of union) {
        const [outer, ...holes] = poly.map((ring) => ring.slice(0, -1).map(([lng, lat]) => ({ lat, lng })));
        m2 += footprintM2(outer!) - holes.reduce((s, h) => s + footprintM2(h), 0);
        per += polygonPerimeterFt(outer!);
      }
      const sqft = sqftFromM2(m2);
      const d = footprintDims(sqft, per);
      const rise = risePer12(avgPitchDegrees(mine.map((p) => ({ pitchDegrees: p.pitchDegrees, areaM2: Math.max(1, p.areaM2) }))));
      return { structure: name, groundSqft: sqft, perimeterFt: per, long: d.long, short: d.short, rise, basis: "traced" as const };
    });
  }
  if (!groundSqft || groundSqft <= 0) return [];
  const d = footprintDims(groundSqft, 0);
  return [{ structure: "Main house", groundSqft, perimeterFt: 2 * (d.long + d.short), long: d.long, short: d.short, rise: risePer12(pitchDegrees ?? 0), basis: "estimated" }];
}
