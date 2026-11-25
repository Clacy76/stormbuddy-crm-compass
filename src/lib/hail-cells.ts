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

export interface ViewBounds { south: number; west: number; north: number; east: number }
/** Most 1° tiles one map response may read (a ~5×6° view); wider views are clamped around their centre. */
export const MAX_VIEW_TILES = 36;

/** Validates and clamps a viewport; returns null for anything unusable. */
export function cleanBounds(b: unknown): ViewBounds | null {
  const v = b as Partial<ViewBounds> | null | undefined;
  if (!v) return null;
  const s = Number(v.south), w = Number(v.west), n = Number(v.north), e = Number(v.east);
  if (![s, w, n, e].every(Number.isFinite) || s >= n || w >= e) return null;
  return { south: Math.max(-89.99, s), west: Math.max(-180, w), north: Math.min(89.99, n), east: Math.min(179.99, e) };
}

/** 1° tiles intersecting the viewport, nearest the centre first, at most `max`. `clamped` says some were left out. */
export function tilesForBounds(b: ViewBounds, max = MAX_VIEW_TILES) {
  const cLat = (b.south + b.north) / 2, cLng = (b.west + b.east) / 2;
  const out: { lat: number; lon: number; d: number }[] = [];
  for (let a = Math.floor(b.south); a <= Math.floor(b.north); a++) for (let o = Math.floor(b.west); o <= Math.floor(b.east); o++) out.push({ lat: a, lon: o, d: Math.hypot(a + 0.5 - cLat, o + 0.5 - cLng) });
  out.sort((x, y) => x.d - y.d);
  return { tiles: out.slice(0, max).map(({ lat, lon }) => ({ lat, lon })), clamped: out.length > max };
}

/** Cells whose square touches the viewport. Over the cap, the largest sizes are kept (never the first-N rows),
 *  so a truncated view still shows every swath core; the caller reports `truncated`. */
export function viewportCells(cells: HailCell[], b: ViewBounds, cap: number) {
  const inside = cells.filter((c) => c.lat + H >= b.south && c.lat - H <= b.north && c.lng + H >= b.west && c.lng - H <= b.east);
  if (inside.length <= cap) return { cells: inside, truncated: false, total: inside.length };
  return { cells: [...inside].sort((x, y) => y.inches - x.inches).slice(0, cap), truncated: true, total: inside.length };
}

/** Exact outer/inner boundary of the union of 0.01° cells: only grid edges with no neighbouring cell,
 *  merged along each grid line. No smoothing or buffering — it traces the same squares that are filled. */
export function footprintEdges(cells: HailCell[]): [number, number][][] {
  const k = (v: number) => Math.round((v - H) / MRMS_CELL_DEG);
  const set = new Set<string>();
  for (const c of cells) if (Number.isFinite(c.lat) && Number.isFinite(c.lng)) set.add(`${k(c.lat)}:${k(c.lng)}`);
  const horiz = new Map<number, number[]>(), vert = new Map<number, number[]>();
  const push = (m: Map<number, number[]>, line: number, at: number) => { (m.get(line) ?? m.set(line, []).get(line)!).push(at); };
  for (const key of set) {
    const [r, c] = key.split(":").map(Number) as [number, number];
    if (!set.has(`${r - 1}:${c}`)) push(horiz, r, c);
    if (!set.has(`${r + 1}:${c}`)) push(horiz, r + 1, c);
    if (!set.has(`${r}:${c - 1}`)) push(vert, c, r);
    if (!set.has(`${r}:${c + 1}`)) push(vert, c + 1, r);
  }
  const d = MRMS_CELL_DEG, out: [number, number][][] = [];
  const merge = (m: Map<number, number[]>, toPath: (line: number, a: number, b: number) => [number, number][]) => {
    for (const [line, list] of m) {
      list.sort((a, b) => a - b);
      let start = list[0]!, prev = start;
      for (let i = 1; i <= list.length; i++) {
        const v = list[i];
        if (v === prev + 1) { prev = v; continue; }
        out.push(toPath(line, start, prev + 1));
        if (v !== undefined) { start = v; prev = v; }
      }
    }
  };
  merge(horiz, (r, a, b) => [[r * d, a * d], [r * d, b * d]]);
  merge(vert, (c, a, b) => [[a * d, c * d], [b * d, c * d]]);
  return out;
}

/** South-west / north-east extent of the cells' squares, or null when empty. */
export function cellsExtent(cells: HailCell[]): [[number, number], [number, number]] | null {
  if (!cells.length) return null;
  let s = 90, w = 180, n = -90, e = -180;
  for (const c of cells) { s = Math.min(s, c.lat - H); n = Math.max(n, c.lat + H); w = Math.min(w, c.lng - H); e = Math.max(e, c.lng + H); }
  return [[s, w], [n, e]];
}

/** Extent of the biggest swath (most cells) after joining cells at most `gap` empty cells apart, so one
 *  distant speck never zooms the map out to a region. Used only for framing; drawing is unaffected. */
export function mainSwathExtent(cells: HailCell[], gap = 2): [[number, number], [number, number]] | null {
  const k = (v: number) => Math.round((v - H) / MRMS_CELL_DEG);
  const byKey = new Map<string, HailCell>();
  for (const c of cells) if (Number.isFinite(c.lat) && Number.isFinite(c.lng)) byKey.set(`${k(c.lat)}:${k(c.lng)}`, c);
  const seen = new Set<string>();
  let best: HailCell[] = [];
  for (const start of byKey.keys()) {
    if (seen.has(start)) continue;
    const group: HailCell[] = [], stack = [start]; seen.add(start);
    while (stack.length) {
      const key = stack.pop()!; group.push(byKey.get(key)!);
      const [r, c] = key.split(":").map(Number) as [number, number];
      for (let dr = -gap - 1; dr <= gap + 1; dr++) for (let dc = -gap - 1; dc <= gap + 1; dc++) {
        const n = `${r + dr}:${c + dc}`;
        if (!seen.has(n) && byKey.has(n)) { seen.add(n); stack.push(n); }
      }
    }
    if (group.length > best.length) best = group;
  }
  return cellsExtent(best);
}
