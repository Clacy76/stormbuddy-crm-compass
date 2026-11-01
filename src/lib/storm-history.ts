import { milesBetween } from "@/lib/noaa";

export interface HistoryEvent { date: string; kind: "hail" | "wind" | "tornado"; size: number | null; miles: number; place: string }
export interface StormHistory { events: HistoryEvent[]; from: string; to: string; radius: number; error: string | null }

export const HISTORY_YEARS = 2;
export const HISTORY_RADIUS_MILES = 10;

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
    const la = Number(f[iLat!]), lo = Number(f[iLon!]);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) continue;
    const miles = milesBetween(lat, lng, la, lo);
    if (miles > radius) continue;
    const mag = Number(f[iMag!]);
    out.push({ date: (f[iV!] ?? "").replace(/\//g, "-"), kind, size: Number.isFinite(mag) && mag > 0 ? mag : null, miles, place: `${f[iCity!]}, ${f[iCo!]} Co., ${f[iSt!]}` });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export function historySummary(events: HistoryEvent[]) {
  const hail = events.filter((e) => e.kind === "hail");
  return {
    hailCount: hail.length,
    biggestHail: hail.reduce<number | null>((m, e) => (e.size != null && (m == null || e.size > m) ? e.size : m), null),
    lastHail: hail[0]?.date ?? null,
    windCount: events.filter((e) => e.kind === "wind").length,
    tornadoCount: events.filter((e) => e.kind === "tornado").length,
  };
}
