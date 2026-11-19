import { cellBounds } from "@/lib/hail-cells";
import type { HailCell } from "@/lib/mrms";
import { milesBetween, validLatLng, type StormReport } from "@/lib/noaa";
import { stormFocusSearch, stormReportEventId, type StormFocusBounds, type StormFocusQuery } from "@/lib/storm-focus";

/** Matches the company-center radius used by the live MRMS feed. */
export const COMPANY_AREA_MILES = 250;

export function hailDataState({ loading, error, stale, areaCount }: { loading: boolean; error: boolean; stale: boolean; areaCount: number }) {
  if (areaCount > 0) return "ready" as const;
  if (loading) return "loading" as const;
  if (stale) return "stale" as const;
  if (error) return "unavailable" as const;
  return "empty" as const;
}

/** Keep the dashboard's ground reports in the same company area as its radar feed. */
export function reportsWithinCompanyArea<T extends StormReport>(reports: T[], home: { lat: number; lng: number }, radius = COMPANY_AREA_MILES) {
  return reports.filter((report) => report.source === "simulated" || report.location === "Simulated storm" || (validLatLng(report.lat, report.lng) && milesBetween(home.lat, home.lng, report.lat, report.lng) <= radius));
}

/** Keep spotter reports and radar estimates distinct; cells are not storm counts. */
export function stormActivity(reports: (StormReport & { day: string })[], cells: HailCell[], validAt?: string | null) {
  const positive = cells.filter((c) => Number.isFinite(c.inches) && c.inches > 0 && validLatLng(c.lat, c.lng));
  const radar = positive.map((c) => ({ kind: "hail" as const, time: "Radar, last 24h", magnitude: String(Math.round(c.inches * 100)),
    location: `Radar · ${c.lat.toFixed(2)}, ${c.lng.toFixed(2)}`, state: "", county: "", comments: "Radar estimate, not a spotter report",
    lat: c.lat, lng: c.lng, day: "today", source: "radar" as const, observedAt: validAt ?? null,
    eventId: `mrms:${validAt ?? "unknown"}:${c.lat.toFixed(5)}:${c.lng.toFixed(5)}`, bounds: cellBounds(c) }));
  const spotter = reports.filter((r) => r.kind === "hail").map((r) => ({ ...r, source: r.source ?? (r.location === "Simulated storm" ? "simulated" as const : "spotter" as const) }));
  const items = [...spotter, ...radar].sort((a, b) => Number(b.magnitude) - Number(a.magnitude));
  let radarBounds: StormFocusBounds | null = null;
  if (positive.length) {
    const bounds = positive.map(cellBounds);
    radarBounds = [[Math.min(...bounds.map((b) => b[0][0])), Math.min(...bounds.map((b) => b[0][1]))], [Math.max(...bounds.map((b) => b[1][0])), Math.max(...bounds.map((b) => b[1][1]))]];
  }
  return { items, detected: items.length > 0, radarCells: radar.length, spotterReports: spotter.length, radarBounds, radarValidAt: validAt ?? null };
}

/** The summary badge fits all company-area detected cells when radar is its largest source. */
export function stormActivityFocus(activity: ReturnType<typeof stormActivity>) {
  const top = activity.items[0];
  if (!top) return undefined;
  if (top.source !== "radar" || activity.radarCells < 2 || !activity.radarBounds) return top;
  const [[south, west], [north, east]] = activity.radarBounds;
  return {
    ...top,
    lat: (south + north) / 2,
    lng: (west + east) / 2,
    bounds: activity.radarBounds,
    location: `Company-area radar · ${activity.radarCells} detected cells`,
    eventId: `mrms-area:${activity.radarValidAt ?? "unknown"}:${south.toFixed(5)}:${west.toFixed(5)}:${north.toFixed(5)}:${east.toFixed(5)}`,
  };
}

type ActivityItem = ReturnType<typeof stormActivity>["items"][number];
export interface StormAffectedArea {
  report: StormReport;
  label: string;
  cellCount: number;
}

function stableHash(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) { hash ^= value.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(36);
}

const gridKey = (lat: number, lng: number) => `${Math.round(lat * 100)}:${Math.round(lng * 100)}`;

/**
 * Group edge/corner-adjacent MRMS cells only for navigation. The resulting bounds
 * are camera/selection bounds, never an inferred storm track or damage footprint.
 */
function radarAreas(items: ActivityItem[]): StormAffectedArea[] {
  const unique = new Map<string, ActivityItem>();
  for (const item of items) {
    if (item.source === "radar" && validLatLng(item.lat, item.lng)) unique.set(gridKey(item.lat, item.lng), item);
  }
  const cells = [...unique.values()].sort((a, b) => a.lat - b.lat || a.lng - b.lng);
  const visited = new Set<string>();
  const areas: StormAffectedArea[] = [];
  for (const cell of cells) {
    const start = gridKey(cell.lat, cell.lng);
    if (visited.has(start)) continue;
    const component: ActivityItem[] = [];
    const stack = [cell];
    visited.add(start);
    while (stack.length) {
      const current = stack.pop()!;
      component.push(current);
      const lat = Math.round(current.lat * 100), lng = Math.round(current.lng * 100);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dy && !dx) continue;
        const key = `${lat + dy}:${lng + dx}`;
        const next = unique.get(key);
        if (next && !visited.has(key)) { visited.add(key); stack.push(next); }
      }
    }
    const bounds = component.map((item) => item.bounds ?? cellBounds(item));
    const south = Math.min(...bounds.map((b) => b[0][0])), west = Math.min(...bounds.map((b) => b[0][1]));
    const north = Math.max(...bounds.map((b) => b[1][0])), east = Math.max(...bounds.map((b) => b[1][1]));
    const top = component.reduce((best, item) => Number(item.magnitude) > Number(best.magnitude) ? item : best, component[0]!);
    const identity = stableHash(component.map(stormReportEventId).sort().join("|"));
    const lat = (south + north) / 2, lng = (west + east) / 2;
    // Coordinates are factual fallbacks; do not infer a city/state from a filename or nearest place.
    const location = component.length === 1
      ? `Radar cell at ${top.lat.toFixed(2)}, ${top.lng.toFixed(2)}`
      : `Radar area · ${component.length} cells · center ${lat.toFixed(3)}, ${lng.toFixed(3)}`;
    const report: StormReport = {
      ...top,
      lat,
      lng,
      bounds: [[south, west], [north, east]],
      location,
      comments: "Adjacent NOAA MRMS cells grouped only for navigation; bounds are not a verified damage footprint.",
      eventId: `mrms-area:${top.observedAt ?? "unknown"}:${identity}`,
    };
    areas.push({ report, label: location, cellCount: component.length });
  }
  return areas;
}

/** Individual verified report points plus separately selectable adjacent-cell radar areas. */
export function stormAffectedAreas(activity: ReturnType<typeof stormActivity>): StormAffectedArea[] {
  const reports = new Map<string, StormAffectedArea>();
  for (const report of activity.items) {
    if (report.source === "radar" || !validLatLng(report.lat, report.lng)) continue;
    const label = [report.location, report.county ? `${report.county} Co.` : "", report.state].filter(Boolean).join(", ");
    const eventId = stormReportEventId(report);
    reports.set(eventId, { report: { ...report, eventId }, label, cellCount: 0 });
  }
  return [...reports.values(), ...radarAreas(activity.items)].sort((a, b) => Number(b.report.magnitude) - Number(a.report.magnitude) || Date.parse(b.report.observedAt ?? "") - Date.parse(a.report.observedAt ?? ""));
}

/** Fit all real points/detection bounds for overview; a single point stays a point. */
export function stormAreasOverviewSearch(areas: StormAffectedArea[]): StormFocusQuery | undefined {
  if (!areas.length) return undefined;
  if (areas.length === 1) return stormFocusSearch(areas[0]!.report);
  const points = areas.flatMap(({ report }) => report.bounds ?? [[report.lat, report.lng] as [number, number]]);
  const south = Math.min(...points.map((p) => p[0])), west = Math.min(...points.map((p) => p[1]));
  const north = Math.max(...points.map((p) => p[0])), east = Math.max(...points.map((p) => p[1]));
  const sources = new Set(areas.map(({ report }) => report.source ?? "spotter"));
  const days = new Set(areas.map(({ report }) => report.day).filter((day): day is string => !!day));
  const times = areas.map(({ report }) => report.observedAt).filter((value): value is string => !!value && Number.isFinite(Date.parse(value))).sort();
  const largest = areas.reduce((best, area) => Number(area.report.magnitude) > Number(best.report.magnitude) ? area : best, areas[0]!);
  return {
    lat: (south + north) / 2,
    lng: (west + east) / 2,
    zoom: 12,
    source: sources.size === 1 ? [...sources][0]! : "mixed",
    event: `hail-overview:${stableHash(areas.map(({ report }) => stormReportEventId(report)).sort().join("|"))}`,
    kind: "hail",
    weather: "hail",
    ...(days.size === 1 ? { day: [...days][0]! } : {}),
    ...(times.length ? { at: times[times.length - 1]! } : {}),
    title: `${sources.has("simulated") ? "SIMULATED TEST INCLUDED · " : ""}${areas.length} hail affected areas · up to ${(Number(largest.report.magnitude) / 100).toFixed(2)}"`,
    bounds: [south, west, north, east].map((n) => n.toFixed(5)).join(","),
  };
}
