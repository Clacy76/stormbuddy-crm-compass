import type { HailCell } from "@/lib/mrms";

/** A neighborhood hit by hail on one day, ranked by how soon its claim window closes. */
export interface KnockZone { id: string; day: string; lat: number; lng: number; inches: number; cells: number; deadline: string; daysLeft: number }

export const KNOCK_MIN_INCHES = 1;
/** ~2.5-mile squares so one storm becomes a handful of knockable neighborhoods. */
const GRID = 0.035;

export function addMonths(day: string, months: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400_000);
}

/** Group one day's radar hail cells into zones; keep only zones whose claim deadline is still ahead but within `warnDays`. */
export function knockZones(days: { day: string; cells: HailCell[] }[], today: string, claimMonths: number, warnDays: number, minInches = KNOCK_MIN_INCHES): KnockZone[] {
  const out: KnockZone[] = [];
  for (const { day, cells } of days) {
    const deadline = addMonths(day, claimMonths);
    const daysLeft = daysBetween(today, deadline);
    if (daysLeft < 0 || daysLeft > warnDays) continue;
    const groups = new Map<string, { lat: number; lng: number; inches: number; n: number }>();
    for (const c of cells) {
      if (c.inches < minInches) continue;
      const k = `${Math.floor(c.lat / GRID)},${Math.floor(c.lng / GRID)}`;
      const g = groups.get(k);
      if (!g) groups.set(k, { lat: c.lat, lng: c.lng, inches: c.inches, n: 1 });
      else { g.n++; if (c.inches > g.inches) { g.inches = c.inches; g.lat = c.lat; g.lng = c.lng; } }
    }
    for (const [k, g] of groups) out.push({ id: `${day}:${k}`, day, lat: g.lat, lng: g.lng, inches: g.inches, cells: g.n, deadline, daysLeft });
  }
  // Soonest deadline first, then biggest hail, then widest damage.
  return out.sort((a, b) => a.daysLeft - b.daysLeft || b.inches - a.inches || b.cells - a.cells);
}
