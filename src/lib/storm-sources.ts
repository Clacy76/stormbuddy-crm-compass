import { hailInches, type ReportKind, type StormReport, type WeatherAlert } from "@/lib/noaa";

/** SPC files cover noon UTC through noon UTC the next day. */
export function convectiveDay(day: string, now = new Date()) {
  if (day !== "today" && day !== "yesterday") return day;
  const date = new Date(now);
  if (date.getUTCHours() < 12) date.setUTCDate(date.getUTCDate() - 1);
  if (day === "yesterday") date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export function reportObservedAt(time: string, day: string): string | null {
  if (!/^\d{4}$/.test(time) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const hour = Number(time.slice(0, 2)), minute = Number(time.slice(2));
  if (hour > 23 || minute > 59) return null;
  const date = new Date(`${day}T12:00:00Z`);
  if (!Number.isFinite(date.getTime())) return null;
  if (hour < 12) date.setUTCDate(date.getUTCDate() + 1);
  date.setUTCHours(hour, minute, 0, 0);
  return date.toISOString();
}

export function filterOfficialReports(reports: StormReport[], state: string, show: Record<ReportKind, boolean>, minHail: number) {
  return reports.filter((r) => (!state || r.state === state) && show[r.kind] && (r.kind !== "hail" || (hailInches(r.magnitude) ?? -1) >= minHail));
}

export function alertIsExpired(alert: Pick<WeatherAlert, "expires">, now = Date.now()) {
  const expires = Date.parse(alert.expires);
  return Number.isFinite(expires) && expires <= now;
}

export function filterOfficialAlerts(alerts: WeatherAlert[], state: string, show: Record<ReportKind, boolean>, now = Date.now()) {
  return alerts.filter((a) => {
    if (alertIsExpired(a, now)) return false;
    if (state && !a.states?.includes(state)) return false;
    if (a.event.includes("Tornado")) return show.tornado;
    if (a.event.includes("Severe Thunderstorm")) return show.hail || show.wind;
    return true;
  });
}

export const US_STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");