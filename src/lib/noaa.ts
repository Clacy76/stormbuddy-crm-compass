// Browser-safe NOAA helpers: SPC storm report parsing and client proximity checks.
export type ReportKind = "hail" | "wind" | "tornado";
export interface StormReport { kind: ReportKind; time: string; magnitude: string; location: string; county: string; state: string; lat: number; lng: number; comments: string; observedAt?: string | null; day?: string; }
export interface WeatherAlert { id: string; event: string; headline: string; areaDesc: string; expires: string; polygons: [number, number][][]; sent?: string; onset?: string; states?: string[]; sourceUrl?: string; }

/** SPC report files: "today", "yesterday", or a YYYY-MM-DD date (convective day, 12Z–12Z). */
export function spcReportUrl(day: string) {
  if (day === "today" || day === "yesterday") return `https://www.spc.noaa.gov/climo/reports/${day}_filtered.csv`;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) throw new Error("Invalid date");
  return `https://www.spc.noaa.gov/climo/reports/${m[1]!.slice(2)}${m[2]}${m[3]}_rpts_filtered.csv`;
}

/** Parses SPC's combined CSV, which has a tornado, wind and hail section each with its own header. */
export function parseSpcCsv(csv: string): StormReport[] {
  const out: StormReport[] = [];
  let kind: ReportKind | null = null;
  for (const raw of csv.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("Time,")) {
      kind = line.includes("F_Scale") ? "tornado" : line.includes("Speed") ? "wind" : line.includes("Size") ? "hail" : null;
      continue;
    }
    if (!kind) continue;
    const parts = line.split(",");
    if (parts.length < 7) continue;
    const lat = Number(parts[5]); const lng = Number(parts[6]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    out.push({ kind, time: parts[0]!, magnitude: parts[1]!, location: parts[2]!, county: parts[3]!, state: parts[4]!, lat, lng, comments: parts.slice(7).join(",") });
  }
  return out;
}

/** Hail size is reported in hundredths of an inch (175 = 1.75"). */
export function hailInches(magnitude: string) { const n = Number(magnitude); return Number.isFinite(n) ? n / 100 : null; }

export function formatMagnitude(r: StormReport) {
  if (r.kind === "hail") { const s = hailInches(r.magnitude); return s === null ? "Size unknown" : `${s.toFixed(2)}" hail`; }
  if (r.kind === "wind") return r.magnitude === "UNK" ? "Wind damage" : `${r.magnitude} mph wind`;
  return r.magnitude === "UNK" ? "Tornado" : `${r.magnitude} tornado`;
}

/** "1903" in UTC → "19:03 UTC" */
export function formatReportTime(t: string) { return /^\d{4}$/.test(t) ? `${t.slice(0, 2)}:${t.slice(2)} UTC` : t; }

/** Includes the observation date so a historical ground report is not mistaken for a storm happening now. */
export function formatReportDateTime(r: StormReport) {
  if (!r.observedAt) return formatReportTime(r.time);
  const d = new Date(r.observedAt);
  if (!Number.isFinite(d.getTime())) return formatReportTime(r.time);
  const date = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(d);
  return `${date} · ${formatReportTime(r.time)}`;
}

export function milesBetween(aLat: number, aLng: number, bLat: number, bLng: number) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat); const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

export const CLIENT_HAIL_RADIUS_MILES = 10;

/** Returns the closest hail report within the radius of a property, or null. */
export function nearestHail(lat: number, lng: number, reports: StormReport[], radius = CLIENT_HAIL_RADIUS_MILES) {
  let best: { report: StormReport; miles: number } | null = null;
  for (const r of reports) {
    if (r.kind !== "hail") continue;
    const miles = milesBetween(lat, lng, r.lat, r.lng);
    if (miles <= radius && (!best || miles < best.miles)) best = { report: r, miles };
  }
  return best;
}
