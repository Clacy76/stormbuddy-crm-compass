import type { HailCell } from "@/lib/mrms";
import type { StormReport } from "@/lib/noaa";

/** Keep spotter reports and radar estimates distinct; cells are not storm counts. */
export function stormActivity(reports: (StormReport & { day: string })[], cells: HailCell[]) {
  const radar = cells.filter((c) => Number.isFinite(c.inches) && c.inches > 0)
    .map((c) => ({ kind: "hail" as const, time: "Radar, last 24h", magnitude: String(c.inches * 100),
      location: `Radar · ${c.lat.toFixed(2)}, ${c.lng.toFixed(2)}`, state: "", county: "", comments: "Radar estimate, not a spotter report",
      lat: c.lat, lng: c.lng, day: "today", source: "radar" as const }));
  const spotter = reports.filter((r) => r.kind === "hail").map((r) => ({ ...r, source: "spotter" as const }));
  const items = [...spotter, ...radar].sort((a, b) => Number(b.magnitude) - Number(a.magnitude));
  return { items, detected: items.length > 0, radarCells: radar.length, spotterReports: spotter.length };
}