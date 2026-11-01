// Turns raw NOAA MRMS MESH cells around one roof into hail-map style sizes (at home, 1, 3, 10 mi).
// Raw MESH is noisy cell to cell and runs large, so we smooth it (Gaussian, ~2 km) and scale it before
// reading sizes. The constants were fitted against Hail Recon impact dates for a Dallas-area address
// (32 of 48 values exact vs 17 before); re-check them against more addresses when possible.
import type { HailCell } from "@/lib/mrms";
import { milesBetween } from "@/lib/noaa";

/** Smallest raw cell stored for history so the smoothing can see the edges of each hail path. */
export const HISTORY_MIN_INCHES = 0.2;
export const SMOOTH_SIGMA_CELLS = 2;
export const SIZE_SCALE = 0.8;
/** Smoothed, scaled hail at or above this shows as the smallest size (0.50"). */
export const SHOW_FROM_INCHES = 0.3;
export const HAIL_BANDS_MILES = [0.5, 1, 3, 10] as const;
const BINS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 2.75, 3, 4, 4.5];

/** Rounds a calibrated size down to the standard hail sizes; anything from SHOW_FROM_INCHES up shows as at least 0.50". */
export function calibratedSize(v: number): number | null {
  if (!(v >= SHOW_FROM_INCHES - 1e-9)) return null;
  let s = BINS[0]!;
  for (const b of BINS) if (v + 1e-6 >= b) s = b;
  return s;
}

/** Largest calibrated hail size within each band around the point; null where none. */
export function calibratedBands(cells: HailCell[], lat: number, lng: number, bands: readonly number[] = HAIL_BANDS_MILES): (number | null)[] {
  const R = Math.max(...bands);
  const pad = Math.ceil(SMOOTH_SIGMA_CELLS * 3);
  const half = Math.ceil((R / 69) / 0.01) + pad;
  const halfLng = Math.ceil((R / (69 * Math.cos((lat * Math.PI) / 180))) / 0.01) + pad;
  const ny = half * 2 + 1, nx = halfLng * 2 + 1;
  // Grid points sit on MRMS cell centres (x.xx5) so every stored cell lands in its own slot.
  const lat0 = Math.floor(lat * 100) / 100 + 0.005 - half * 0.01, lng0 = Math.floor(lng * 100) / 100 + 0.005 - halfLng * 0.01;
  let g = new Float32Array(ny * nx);
  for (const c of cells) {
    const i = Math.round((c.lat - lat0) / 0.01), j = Math.round((c.lng - lng0) / 0.01);
    if (i >= 0 && i < ny && j >= 0 && j < nx && c.inches > g[i * nx + j]!) g[i * nx + j] = c.inches;
  }
  // Separable Gaussian blur (zero outside the window).
  const k: number[] = []; let ks = 0;
  for (let d = -pad; d <= pad; d++) { const w = Math.exp(-(d * d) / (2 * SMOOTH_SIGMA_CELLS ** 2)); k.push(w); ks += w; }
  for (let d = 0; d < k.length; d++) k[d]! /= ks;
  const t = new Float32Array(ny * nx);
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) { let s = 0; for (let d = -pad; d <= pad; d++) { const jj = j + d; if (jj >= 0 && jj < nx) s += g[i * nx + jj]! * k[d + pad]!; } t[i * nx + j] = s; }
  g = new Float32Array(ny * nx);
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) { let s = 0; for (let d = -pad; d <= pad; d++) { const ii = i + d; if (ii >= 0 && ii < ny) s += t[ii * nx + j]! * k[d + pad]!; } g[i * nx + j] = s; }
  const best = bands.map(() => 0);
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) {
    const v = g[i * nx + j]! * SIZE_SCALE; if (v < SHOW_FROM_INCHES) continue;
    const m = milesBetween(lat, lng, lat0 + i * 0.01, lng0 + j * 0.01);
    bands.forEach((b, n) => { if (m <= b && v > best[n]!) best[n] = v; });
  }
  return best.map((v) => calibratedSize(v));
}
