import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { fromHex, tileCells, tilesAround, type HailCell } from "@/lib/mrms";
import { milesBetween } from "@/lib/noaa";
import { addMonths, knockZones, type KnockZoneQuery } from "@/lib/knock-zones";

/**
 * The one Where to Knock read: stored NOAA MRMS daily hail tiles around a point, ranked by knockZones.
 * `today` is the day the window is measured from (UTC today unless a caller supplies a local or planned date).
 */
export async function loadKnockZones(client: SupabaseClient<Database>, data: KnockZoneQuery, today = new Date().toISOString().slice(0, 10)) {
  // Storm days whose assumed deadline lands between `today` and `today` + warnDays.
  const from = addMonths(today, -data.claimMonths);
  const to = new Date(Date.parse(`${from}T12:00:00Z`) + data.warnDays * 86400_000).toISOString().slice(0, 10);
  const byDay = new Map<string, HailCell[]>();
  let failedTiles = 0;
  for (const t of tilesAround(data.lat, data.lng, data.miles)) {
    const { data: rows, error } = await client.from("hail_tiles").select("day,cells").eq("tile_lat", t.lat).eq("tile_lon", t.lon).gte("day", from).lte("day", to).limit(1000);
    if (error) { console.error(error); failedTiles++; continue; }
    for (const r of (rows ?? []) as { day: string; cells: unknown }[]) {
      const list = byDay.get(r.day) ?? [];
      for (const c of tileCells(t.lat, t.lon, fromHex(r.cells as string))) if (milesBetween(data.lat, data.lng, c.lat, c.lng) <= data.miles) list.push(c);
      byDay.set(r.day, list);
    }
  }
  const zones = knockZones([...byDay].map(([day, cells]) => ({ day, cells })), today, data.claimMonths, data.warnDays);
  return { zones, from, to, today, failedTiles };
}
