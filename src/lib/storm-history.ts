import { milesBetween, validLatLng } from "@/lib/noaa";

export interface HistoryEvent { date: string; kind: "hail" | "wind" | "tornado"; size: number | null; miles: number; place: string; source?: "report" | "radar" }
export interface StormHistory { events: HistoryEvent[]; from: string; to: string; radius: number; error: string | null }

export const HISTORY_YEARS = 2;
export const HISTORY_RADIUS_MILES = 10;

/** NOAA convective day (12:00 UTC–12:00 UTC) plus the original UTC observation time. */
export function stormDay(utc: string): string {
  const d = new Date(utc.replace(/\//g, "-").replace(" ", "T") + (utc.endsWith("Z") ? "" : "Z"));
  if (Number.isNaN(d.getTime())) return utc;
  const day = new Date(d.getTime() - 12 * 3600_000).toISOString().slice(0, 10);
  return `${day} ${d.toISOString().slice(11, 16)}`;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ",") { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur); return out;
}

/** Parses NWS local storm reports (Iowa Mesonet CSV) and keeps hail/wind/tornado within the radius, newest first. */
export function parseLsrHistory(csv: string, lat: number, lng: number, radius = HISTORY_RADIUS_MILES): HistoryEvent[] {
  const lines = csv.trim().split(/\r?\n/);
  const head = splitCsvLine(lines[0] ?? "");
  const ix = (n: string) => head.indexOf(n);
  const [iV, iLat, iLon, iMag, iT, iCity, iCo, iSt] = ["VALID2", "LAT", "LON", "MAG", "TYPECODE", "CITY", "COUNTY", "STATE"].map(ix);
  const kinds: Record<string, HistoryEvent["kind"]> = { H: "hail", G: "wind", D: "wind", T: "tornado" };
  const out: HistoryEvent[] = [];
  for (const line of lines.slice(1)) {
    const f = splitCsvLine(line);
    const kind = kinds[f[iT!] ?? ""];
    if (!kind) continue;
    if (!f[iLat!]?.trim() || !f[iLon!]?.trim()) continue;
    const la = Number(f[iLat!]), lo = Number(f[iLon!]);
    if (!validLatLng(la, lo)) continue;
    const miles = milesBetween(lat, lng, la, lo);
    if (miles > radius) continue;
    const mag = Number(f[iMag!]);
    out.push({ date: stormDay(f[iV!] ?? ""), kind, size: Number.isFinite(mag) && mag > 0 ? mag : null, miles, place: `${f[iCity!]}, ${f[iCo!]} Co., ${f[iSt!]}` });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export function historySummary(events: HistoryEvent[]) {
  const hail = events.filter((e) => e.kind === "hail");
  return {
    hailCount: hail.length,
    hailDays: new Set(hail.map((e) => e.date.slice(0, 10))).size,
    biggestHail: hail.reduce<number | null>((m, e) => (e.size != null && (m == null || e.size > m) ? e.size : m), null),
    lastHail: hail[0]?.date ?? null,
    windCount: events.filter((e) => e.kind === "wind").length,
    tornadoCount: events.filter((e) => e.kind === "tornado").length,
  };
}

export const HISTORY_BANDS = [0.5, 1, 3, 10] as const;
export interface HistoryRow { day: string; hail: (number | null)[]; wind: number | null; windDamage: boolean; tornado: boolean; radar: boolean; reported: boolean; spotterHail: { size: number; miles: number } | null }

/** Minimum radar-estimated hail kept; smaller radar estimates rarely damage roofs and add noise. */
export const RADAR_MIN_INCHES = 0.5;
export const RADAR_MIN_PROB = 50;

/** Parses NOAA SWDI NEXRAD hail signatures (nx3hail CSV) near a point. Times are UTC; the storm day is the Central-time date. */
export function parseRadarHail(csv: string, lat: number, lng: number, radius = HISTORY_RADIUS_MILES): HistoryEvent[] {
  const out: HistoryEvent[] = [];
  for (const line of csv.split(/\r?\n/)) {
    if (!/^\d{4}-/.test(line)) continue;
    const [z, wsr, , prob, , size, la, lo] = line.split(",");
    const p = Number(prob), s = Number(size), a = Number(la), o = Number(lo);
    if (!(p >= RADAR_MIN_PROB) || !(s >= RADAR_MIN_INCHES) || !la?.trim() || !lo?.trim() || !validLatLng(a, o)) continue;
    const miles = milesBetween(lat, lng, a, o);
    if (miles > radius) continue;
    out.push({ date: stormDay(z!), kind: "hail", size: s, miles, place: `Radar ${wsr}`, source: "radar" });
  }
  return out;
}

/** One row per storm day: largest hail at the home (≤0.5 mi), within 1, 3 and 10 mi, plus strongest wind and any tornado. */
export function historyTable(events: HistoryEvent[], radarDays?: Set<string>): HistoryRow[] {
  const days = new Map<string, HistoryRow>();
  for (const e of events) {
    const day = e.date.slice(0, 10);
    const r = days.get(day) ?? { day, hail: HISTORY_BANDS.map(() => null), wind: null, windDamage: false, tornado: false, radar: false, reported: false, spotterHail: null };
    // On days covered by the full radar hail map, the map sets the sizes; the biggest spotter report is kept alongside.
    const mapped = radarDays?.has(day) && e.source !== "radar";
    if (mapped && e.kind === "hail" && e.size != null) { if (!r.spotterHail || e.size > r.spotterHail.size) r.spotterHail = { size: e.size, miles: e.miles }; }
    else if (e.kind === "hail" && e.size != null) HISTORY_BANDS.forEach((b, i) => { if (e.miles <= b && (r.hail[i] == null || e.size! > r.hail[i]!)) r.hail[i] = e.size; });
    if (e.kind === "wind") { if (e.size != null) r.wind = Math.max(r.wind ?? 0, e.size); else r.windDamage = true; }
    if (e.kind === "tornado") r.tornado = true;
    if (e.source === "radar") r.radar = true; else r.reported = true;
    days.set(day, r);
  }
  return [...days.values()].sort((a, b) => b.day.localeCompare(a.day));
}

/** Standard hail sizes (inches) used by insurers and hail-map services; radar estimates snap down to the nearest one. */
export const STANDARD_HAIL_SIZES = [0.5, 0.75, 0.88, 1, 1.25, 1.5, 1.75, 2, 2.5, 2.75, 3, 4, 4.5] as const;
export function snapHail(inches: number | null): number | null {
  if (inches == null || inches < STANDARD_HAIL_SIZES[0] - 0.005) return null;
  let s: number = STANDARD_HAIL_SIZES[0];
  for (const v of STANDARD_HAIL_SIZES) if (inches + 0.005 >= v) s = v;
  return s;
}

/** A storm day counts as an impact date when hail fell within this many miles of the home (as Hail Recon lists them). */
export const IMPACT_MILES = 3;
/** Splits history rows into impact dates (hail ≤ 3 mi) and nearby storm days (hail 3–10 mi or wind only); sizes snapped to standard hail sizes. */
export function splitImpactRows(rows: HistoryRow[]): { impact: HistoryRow[]; nearby: HistoryRow[] } {
  const idx = HISTORY_BANDS.indexOf(IMPACT_MILES as (typeof HISTORY_BANDS)[number]);
  const snapped = rows.map((r) => ({ ...r, hail: r.hail.map(snapHail) }));
  return { impact: snapped.filter((r) => r.hail[idx] != null), nearby: snapped.filter((r) => r.hail[idx] == null) };
}
