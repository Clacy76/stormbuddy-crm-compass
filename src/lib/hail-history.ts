import type { SupabaseClient } from "@supabase/supabase-js";
import { fromHex, tileCells, tilesAround, type HailCell } from "@/lib/mrms";
import { calibratedBands, SMOOTH_SIGMA_CELLS } from "@/lib/hail-calibrate";
import type { DayBands } from "@/lib/proposal-facts";

/** Two years of calibrated radar hail per day at one point, read as the caller (RLS applies). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function mrmsDayBands(supabase: SupabaseClient<any>, lat: number, lng: number): Promise<DayBands[]> {
  const since = new Date(Date.now() - 731 * 86400_000).toISOString().slice(0, 10);
  const tiles = tilesAround(lat, lng, 10 + SMOOTH_SIGMA_CELLS * 3 * 0.7);
  const byDay = new Map<string, HailCell[]>();
  for (const t of tiles) {
    const { data: rows, error } = await supabase.from("hail_tiles").select("day,cells").eq("tile_lat", t.lat).eq("tile_lon", t.lon).gte("day", since).limit(1000);
    if (error) { console.error(error); throw new Error("Stored radar history unavailable"); }
    for (const r of (rows ?? []) as { day: string; cells: unknown }[]) {
      const list = byDay.get(r.day) ?? [];
      for (const c of tileCells(t.lat, t.lon, fromHex(r.cells as string))) if (Math.abs(c.lat - lat) < 0.25 && Math.abs(c.lng - lng) < 0.3) list.push(c);
      byDay.set(r.day, list);
    }
  }
  return [...byDay].map(([day, cells]) => ({ day, bands: calibratedBands(cells, lat, lng) }));
}
