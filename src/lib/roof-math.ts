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

/** Display helpers: sq ft 0 decimals, squares 2 decimals, pitch whole X/12. */
export const fmtSqft = (sqft: number) => sqft.toLocaleString("en-US", { maximumFractionDigits: 0 });
export const fmtSquares = (sq: number) => sq.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtPitch = (degrees: number) => `${Math.round(risePer12(degrees))}/12`;
