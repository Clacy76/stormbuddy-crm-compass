/** Hail size scale for map swaths: light = small hail, darker = bigger hail. Index maps to CSS var --hail-N. */
export const HAIL_SCALE = [
  { min: 0, label: '< ¾"' },
  { min: 0.75, label: '¾"' },
  { min: 1, label: '1"' },
  { min: 1.5, label: '1½"' },
  { min: 2, label: '2"' },
  { min: 2.5, label: '2½"' },
  { min: 3, label: '3"+' },
] as const;

/** 1-based band for a hail size in inches (½" yellow → 3"+ deep purple). */
export function hailBand(inches: number): number {
  let band = 1;
  HAIL_SCALE.forEach((s, i) => { if (inches >= s.min) band = i + 1; });
  return band;
}
