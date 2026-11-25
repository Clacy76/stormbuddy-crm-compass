// Exact NOAA MRMS hail footprint geometry: each 0.01° grid cell is drawn as its own rectangle.
// No smoothing, buffering, hulls or report-based shapes — what the radar grid says, where it says it.
import type { HailCell } from "@/lib/mrms";
import { hailBand } from "@/lib/hail-colors";
import { milesBetween, validLatLng } from "@/lib/noaa";

export const MRMS_CELL_DEG = 0.01;
const H = MRMS_CELL_DEG / 2;

/** South-west / north-east corners of the grid cell whose centre is (lat, lng). */
export function cellBounds(c: { lat: number; lng: number }): [[number, number], [number, number]] {
  return [[c.lat - H, c.lng - H], [c.lat + H, c.lng + H]];
}

export interface CellRun { band: number; inches: number; bounds: [[number, number], [number, number]] }

/** Return the largest real cell near a property, retaining the cell—not property—coordinates. */
export function largestHailNear(cells: HailCell[], lat: number, lng: number, radiusMiles: number) {
  let best: { inches: number; miles: number; lat: number; lng: number } | null = null;
  for (const cell of cells) {
    if (!validLatLng(cell.lat, cell.lng) || !Number.isFinite(cell.inches)) continue;
    const miles = milesBetween(lat, lng, cell.lat, cell.lng);
    if (miles <= radiusMiles && (!best || cell.inches > best.inches)) best = { inches: cell.inches, miles, lat: cell.lat, lng: cell.lng };
  }
  return best;
}

/** Merges horizontally adjacent cells in the same row and colour band into one rectangle.
 *  Purely a drawing optimisation: the union covers exactly the same ground, never more. */
export function cellRuns(cells: HailCell[]): CellRun[] {
  const key = (v: number) => Math.round(v / MRMS_CELL_DEG);
  const rows = new Map<number, HailCell[]>();
  for (const c of cells) { const r = key(c.lat - H); (rows.get(r) ?? rows.set(r, []).get(r)!).push(c); }
  const out: CellRun[] = [];
  for (const row of rows.values()) {
    row.sort((a, b) => a.lng - b.lng);
    let start: HailCell | null = null, prev: HailCell | null = null, max = 0;
    const flush = () => { if (start && prev) out.push({ band: hailBand(max), inches: max, bounds: [[start.lat - H, start.lng - H], [start.lat + H, prev.lng + H]] }); };
    for (const c of row) {
      if (start && prev && key(c.lng - H) === key(prev.lng - H) + 1 && hailBand(c.inches) === hailBand(prev.inches)) { prev = c; max = Math.max(max, c.inches); continue; }
      flush(); start = c; prev = c; max = c.inches;
    }
    flush();
  }
  return out;
}

/** Radar size of the cell containing the point, or 0 when no radar cell covers it (no interpolation across gaps). */
export function cellAt(cells: HailCell[], lat: number, lng: number): number {
  let best = 0;
  for (const c of cells) if (Math.abs(lat - c.lat) <= H && Math.abs(lng - c.lng) <= H && c.inches > best) best = c.inches;
  return best;
}

/** Constant-time hover lookup by integer cell row/column; gaps stay empty. */
export function cellLookup(cells: HailCell[]) {
  const index = new Map<string, number>();
  const key = (lat: number, lng: number) => `${Math.round((lat - H) / MRMS_CELL_DEG)}:${Math.round((lng - H) / MRMS_CELL_DEG)}`;
  for (const c of cells) {
    if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng) || !Number.isFinite(c.inches)) continue;
    const k = key(c.lat, c.lng);
    index.set(k, Math.max(index.get(k) ?? 0, c.inches));
  }
  return (lat: number, lng: number) => index.get(key(lat, lng)) ?? 0;
}

/** Observation-period label for the radar layer, which is a rolling window independent of the report day picker. */
export function radarPeriodLabel(validAt: string | null, stale: boolean) {
  if (!validAt) return "Radar hail footprint unavailable";
  const d = new Date(validAt);
  if (!Number.isFinite(d.getTime())) return "Radar hail footprint unavailable";
  const t = `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} UTC`;
  return stale ? `Radar hail footprint OUT OF DATE · last update ${t}` : `Radar hail footprint (NOAA MRMS MESH) · 24 h ending ${t}`;
}

/** Stored archive day label: MRMS convective day D covers 12:00 UTC D to 12:00 UTC D+1 (same as SPC report days). */
export function archiveDayLabel(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "Radar hail history unavailable";
  const next = new Date(`${day}T12:00:00Z`); next.setUTCDate(next.getUTCDate() + 1);
  return `Stored NOAA MRMS hail · ${day} 12:00 UTC – ${next.toISOString().slice(0, 10)} 12:00 UTC`;
}
