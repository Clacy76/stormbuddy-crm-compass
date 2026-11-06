// Map-traced roof correction: facets are lat/lng polygons drawn over satellite
// imagery. All areas come from georeferenced geometry (never screen pixels), so
// map zoom/resize cannot change a measurement. Pitch is applied exactly once:
// traced polygon = ground footprint; slope area = footprint × pitch multiplier.

import { avgPitchDegrees, flatPercent, footprintM2, pitchMultiplier, risePer12, sqftFromM2, type LatLng } from "./roof-math";

export interface TraceFacet {
  /** Georeferenced polygon vertices, in order. */
  path: LatLng[];
  pitchDegrees: number;
  /** google-seeded = calibrated from the scan's plane; hand-traced = drawn by the user. */
  source: "google-seeded" | "hand-traced";
}

export interface ScanSegment {
  pitchDegrees: number;
  areaM2: number;
  groundAreaM2: number;
  sw: LatLng;
  ne: LatLng;
}

/** Ground footprint m² of a traced polygon (geodesic, zoom-independent). */
export const polygonGroundM2 = (path: LatLng[]) => footprintM2(path);

/** Sloped m² of one traced facet. Pitch correction applied here, exactly once. */
export const facetSlopeM2 = (path: LatLng[], pitchDegrees: number) =>
  footprintM2(path) * pitchMultiplier(risePer12(pitchDegrees));

/** Bounding box of a polygon path (for legacy box rendering and bounds checks). */
export function pathBounds(path: LatLng[]): { sw: LatLng; ne: LatLng } {
  return {
    sw: { lat: Math.min(...path.map((p) => p.lat)), lng: Math.min(...path.map((p) => p.lng)) },
    ne: { lat: Math.max(...path.map((p) => p.lat)), lng: Math.max(...path.map((p) => p.lng)) },
  };
}

/** Scale a polygon around its centroid so its geodesic ground area hits targetM2. */
export function scalePathToArea(path: LatLng[], targetM2: number): LatLng[] {
  const current = footprintM2(path);
  if (current <= 0 || targetM2 <= 0) return path;
  const k = Math.sqrt(targetM2 / current);
  const cLat = path.reduce((n, p) => n + p.lat, 0) / path.length;
  const cLng = path.reduce((n, p) => n + p.lng, 0) / path.length;
  // Scale in local meters so longitude shrink matches latitude at this latitude.
  const cos = Math.cos((cLat * Math.PI) / 180);
  return path.map((p) => ({
    lat: cLat + (p.lat - cLat) * k,
    lng: cLng + ((p.lng - cLng) * k * cos) / Math.max(1e-9, cos),
  }));
}

/**
 * Seed editable facets from a Google scan. Each plane's bounding box is scaled so
 * its geodesic area equals the plane's measured ground area — the starting total
 * equals the scan exactly, and every area is geometry-derived from the start.
 */
export function seedFacetsFromSegments(segments: ScanSegment[]): TraceFacet[] {
  return segments
    .filter((s) => s.areaM2 > 0 && s.ne.lat > s.sw.lat && s.ne.lng > s.sw.lng)
    .map((s) => {
      const box: LatLng[] = [
        { lat: s.sw.lat, lng: s.sw.lng },
        { lat: s.sw.lat, lng: s.ne.lng },
        { lat: s.ne.lat, lng: s.ne.lng },
        { lat: s.ne.lat, lng: s.sw.lng },
      ];
      const ground = s.groundAreaM2 > 0 ? s.groundAreaM2 : s.areaM2 / pitchMultiplier(risePer12(s.pitchDegrees));
      return { path: scalePathToArea(box, ground), pitchDegrees: s.pitchDegrees, source: "google-seeded" as const };
    });
}

/** Totals for traced facets, always recomputed from path geometry. */
export function traceTotals(facets: TraceFacet[]) {
  const rows = facets.map((f) => {
    const groundAreaM2 = polygonGroundM2(f.path);
    const areaM2 = facetSlopeM2(f.path, f.pitchDegrees);
    return { ...f, groundAreaM2, areaM2, ...pathBounds(f.path) };
  });
  const sqft = rows.reduce((n, r) => n + sqftFromM2(r.areaM2), 0);
  const groundSqft = rows.reduce((n, r) => n + sqftFromM2(r.groundAreaM2), 0);
  const segs = rows.map((r) => ({ pitchDegrees: r.pitchDegrees, areaM2: r.areaM2 }));
  return { rows, sqft, groundSqft, pitchDegrees: avgPitchDegrees(segs), flatPct: flatPercent(segs) };
}

/** Signed and absolute error of a measured value vs a benchmark, in percent. */
export function compareToBenchmark(measuredSqft: number, benchmarkSqft: number) {
  const signedPct = benchmarkSqft > 0 ? (measuredSqft / benchmarkSqft - 1) * 100 : 0;
  return { signedPct, absPct: Math.abs(signedPct) };
}

/** Server-side validation of traced facets. Returns an error message or null. */
export function traceFacetError(facets: TraceFacet[]): string | null {
  if (!Array.isArray(facets) || facets.length < 1 || facets.length > 60) return "Keep between 1 and 60 roof facets";
  for (const f of facets) {
    if (!Array.isArray(f.path) || f.path.length < 3 || f.path.length > 40) return "Each facet needs 3 to 40 corners";
    for (const p of f.path) {
      if (!Number.isFinite(p?.lat) || !Number.isFinite(p?.lng) || Math.abs(p.lat) > 85 || Math.abs(p.lng) > 180) return "A facet corner sits outside the map";
    }
    const ground = polygonGroundM2(f.path);
    if (ground < 1 || ground > 20000) return "A facet is too small or too large";
    if (!Number.isFinite(f.pitchDegrees) || f.pitchDegrees < 0 || f.pitchDegrees > 60) return "Pitch must be between 0/12 and 20/12";
    if (f.source !== "google-seeded" && f.source !== "hand-traced") return "Unknown facet source";
  }
  return null;
}
