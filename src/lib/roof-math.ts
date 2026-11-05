// Roof measurement math, copied exactly from Buddy Scope (src/lib/roof.ts there)
// so both products give identical numbers for the same address.

export const SQFT_PER_M2 = 10.7639;
const EARTH_RADIUS_M = 6378137;

export interface Segment { pitchDegrees: number; areaM2: number }
export interface LatLng { lat: number; lng: number }

/** Sloped roof area in square feet (no rounding). */
export const sqftFromM2 = (areaM2: number) => areaM2 * SQFT_PER_M2;

/** Area-weighted average pitch in degrees; 0 with no segments. */
export function avgPitchDegrees(segments: Segment[]): number {
  const total = segments.reduce((n, s) => n + s.areaM2, 0);
  if (!segments.length || total <= 0) return 0;
  return segments.reduce((n, s) => n + s.pitchDegrees * s.areaM2, 0) / total;
}

/** Rise per 12 of run. */
export const risePer12 = (degrees: number) => Math.tan((degrees * Math.PI) / 180) * 12;

/** Slope multiplier: √(1 + (rise/12)²). Used for traced outlines and roof lines. */
export const pitchMultiplier = (rise: number) => Math.sqrt(1 + (rise / 12) ** 2);

/** Footprint m² of a traced outline (shoelace on a local flat projection). */
export function footprintM2(points: LatLng[]): number {
  if (points.length < 3) return 0;
  const lat0 = (points.reduce((n, p) => n + p.lat, 0) / points.length) * (Math.PI / 180);
  const xy = points.map((p) => ({
    x: ((p.lng * Math.PI) / 180) * EARTH_RADIUS_M * Math.cos(lat0),
    y: ((p.lat * Math.PI) / 180) * EARTH_RADIUS_M,
  }));
  let sum = 0;
  for (let i = 0; i < xy.length; i++) {
    const a = xy[i]!, b = xy[(i + 1) % xy.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

/** Sloped sq ft for a traced outline at a given rise/12. */
export const tracedSqft = (points: LatLng[], rise: number) => footprintM2(points) * SQFT_PER_M2 * pitchMultiplier(rise);

/** Raw squares, before waste. */
export const squares = (sqft: number) => sqft / 100;

export const DEFAULT_WASTE = 10;
export const clampWaste = (w: number) => Math.min(25, Math.max(0, w));

/** Squares with waste, rounded UP to the nearest 1/3 square (one bundle). */
export const squaresWithWaste = (sqft: number, wastePct: number) => Math.ceil((sqft / 100) * (1 + wastePct / 100) * 3) / 3;

/** Invoice quantity: squares with waste rounded to 2 decimals (no bundle round-up). */
export const invoiceSquares = (sqft: number, wastePct: number) => Math.round((sqft / 100) * (1 + wastePct / 100) * 100) / 100;

/** Low-slope share: segments under 2/12 count as flat; whole-number percent. */
export function flatPercent(segments: Segment[]): number {
  const total = segments.reduce((n, s) => n + s.areaM2, 0);
  if (total <= 0) return 0;
  const flat = segments.filter((s) => risePer12(s.pitchDegrees) < 2).reduce((n, s) => n + s.areaM2, 0);
  return Math.round((flat / total) * 100);
}

export interface BoxPlane {
  pitchDegrees: number;
  rotationDegrees?: number;
  sw: LatLng;
  ne: LatLng;
  /** Original Google plane the box came from: areas scale with box size and pitch ratio, so an untouched box keeps Google's measured area. */
  base?: { pitchDegrees: number; areaM2: number; groundAreaM2: number; sw: LatLng; ne: LatLng };
}

/** Rise/12 back to degrees (inverse of risePer12). */
export const riseToDegrees = (rise: number) => (Math.atan(rise / 12) * 180) / Math.PI;

/** Footprint m² of a plane's sw/ne bounding box. */
export function boxGroundM2(sw: LatLng, ne: LatLng): number {
  return footprintM2([
    { lat: sw.lat, lng: sw.lng },
    { lat: sw.lat, lng: ne.lng },
    { lat: ne.lat, lng: ne.lng },
    { lat: ne.lat, lng: sw.lng },
  ]);
}

/** Sloped m² of one box plane at its pitch. */
export const planeSlopedM2 = (sw: LatLng, ne: LatLng, pitchDegrees: number) =>
  boxGroundM2(sw, ne) * pitchMultiplier(risePer12(pitchDegrees));

/** Totals for hand-adjusted box planes, recomputed from box geometry (never trust client-sent areas). */
export function planeTotals(planes: BoxPlane[]) {
  const rows = planes.map((p) => {
    if (p.base && p.base.areaM2 > 0) {
      const scale = boxGroundM2(p.sw, p.ne) / Math.max(1e-9, boxGroundM2(p.base.sw, p.base.ne));
      const pitchRatio = pitchMultiplier(risePer12(p.pitchDegrees)) / pitchMultiplier(risePer12(p.base.pitchDegrees));
      return { ...p, groundAreaM2: p.base.groundAreaM2 * scale, areaM2: p.base.areaM2 * scale * pitchRatio };
    }
    const groundAreaM2 = boxGroundM2(p.sw, p.ne);
    const areaM2 = planeSlopedM2(p.sw, p.ne, p.pitchDegrees);
    return { ...p, groundAreaM2, areaM2 };
  });
  const sqft = rows.reduce((n, r) => n + sqftFromM2(r.areaM2), 0);
  const groundSqft = rows.reduce((n, r) => n + sqftFromM2(r.groundAreaM2), 0);
  return { rows, sqft, groundSqft, pitchDegrees: avgPitchDegrees(rows), flatPct: flatPercent(rows) };
}

/** Display helpers: sq ft 0 decimals, squares 2 decimals, pitch whole X/12. */
export const fmtSqft = (sqft: number) => sqft.toLocaleString("en-US", { maximumFractionDigits: 0 });
export const fmtSquares = (sq: number) => sq.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtPitch = (degrees: number) => `${Math.round(risePer12(degrees))}/12`;
