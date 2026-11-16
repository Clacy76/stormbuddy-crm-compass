import { cellBounds } from "@/lib/hail-cells";
import type { HailCell } from "@/lib/mrms";
import { validLatLng, type StormReport } from "@/lib/noaa";
import type { StormFocusBounds } from "@/lib/storm-focus";

/** Keep spotter reports and radar estimates distinct; cells are not storm counts. */
export function stormActivity(reports: (StormReport & { day: string })[], cells: HailCell[], validAt?: string | null) {
  const positive = cells.filter((c) => Number.isFinite(c.inches) && c.inches > 0 && validLatLng(c.lat, c.lng));
  const radar = positive.map((c) => ({ kind: "hail" as const, time: "Radar, last 24h", magnitude: String(c.inches * 100),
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
