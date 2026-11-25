import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fromHex, tileCells, tilesAround, type HailCell } from "@/lib/mrms";
import { cleanBounds, largestHailNear, tilesForBounds, viewportCells, type ViewBounds } from "@/lib/hail-cells";
import { milesBetween, validLatLng } from "@/lib/noaa";
import { HAIL_BANDS_MILES } from "@/lib/hail-calibrate";
import { mrmsDayBands } from "@/lib/hail-history";
import { COMPANY_AREA_MILES } from "@/lib/storm-activity";

/** Radar hail estimated within this distance of a home is flagged as "near" it (a radar estimate, not a confirmed roof hit). */
export const AT_HOME_MILES = 0.5;
/** Live radar older than this is treated as stale: no address flags are produced. */
export const LIVE_MAX_AGE_MINUTES = 90;
/** Most full-resolution cells sent to the map in one response. */
export const MAP_CELL_CAP = 60000;

/** True when a tile timestamp is missing, unparseable, more than 5 minutes in the future, or older than LIVE_MAX_AGE_MINUTES. */
export function isLiveStale(validAt: string | null | undefined, now = Date.now()) {
  if (!validAt) return true;
  const t = new Date(validAt).getTime();
  return !Number.isFinite(t) || t - now > 5 * 60_000 || now - t > LIVE_MAX_AGE_MINUTES * 60_000;
}

/** Keeps only tiles whose own timestamp is fresh, so one fresh tile never revives another tile's old hail. */
export function freshTiles<T extends { valid_at: string | null }>(rows: T[], now = Date.now()) {
  const fresh = rows.filter((r) => !isLiveStale(r.valid_at, now));
  const validAt = fresh.reduce<string | null>((m, r) => (!m || r.valid_at! > m ? r.valid_at : m), null);
  const lastValidAt = rows.reduce<string | null>((m, r) => {
    const time = new Date(r.valid_at ?? "").getTime();
    return Number.isFinite(time) && time <= now + 5 * 60_000 && (!m || r.valid_at! > m) ? r.valid_at : m;
  }, null);
  return { fresh, validAt, lastValidAt, staleCount: rows.length - fresh.length };
}

/** Live radar hail (last 24h, NOAA MRMS): map cells around the company area plus the size at each watched home. */
export const getLiveHail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { center: { lat: number; lng: number }; points: { id: string; lat: number; lng: number }[]; bounds?: ViewBounds }) => {
    const ok = (p: { lat: number; lng: number }) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
    if (!ok(input?.center)) throw new Error("Bad center");
    const points = (Array.isArray(input.points) ? input.points : []).filter(ok).slice(0, 2000).map((p) => ({ id: String(p.id).slice(0, 80), lat: p.lat, lng: p.lng }));
    return { center: { lat: input.center.lat, lng: input.center.lng }, points, bounds: cleanBounds(input.bounds) };
  })
  .handler(async ({ data, context }) => {
    const keys = new Map<string, { lat: number; lon: number }>();
    for (const t of tilesAround(data.center.lat, data.center.lng, COMPANY_AREA_MILES)) keys.set(`${t.lat},${t.lon}`, t);
    for (const p of data.points) for (const t of tilesAround(p.lat, p.lng, AT_HOME_MILES)) keys.set(`${t.lat},${t.lon}`, t);
    const view = data.bounds ? tilesForBounds(data.bounds) : null;
    for (const t of view?.tiles ?? []) keys.set(`${t.lat},${t.lon}`, t);
    const lats = [...new Set([...keys.values()].map((k) => k.lat))];
    const lons = [...new Set([...keys.values()].map((k) => k.lon))];
    const { data: rows, error } = await context.supabase.from("hail_live").select("tile_lat,tile_lon,cells,valid_at").in("tile_lat", lats).in("tile_lon", lons);
    if (error) { console.error(error); return { cells: [], truncated: false, hits: [], validAt: null, stale: true, error: "Live hail unavailable." }; }
    const byTile = new Map<string, HailCell[]>();
    const { fresh, validAt, lastValidAt, staleCount } = freshTiles(rows ?? []);
    for (const r of fresh) {
      const k = `${r.tile_lat},${r.tile_lon}`; if (!keys.has(k)) continue;
      byTile.set(k, tileCells(r.tile_lat, r.tile_lon, fromHex(r.cells as unknown as string)));
    }
    const stale = (rows ?? []).length > 0 && fresh.length === 0;
    const hits: { id: string; inches: number; miles: number; lat: number; lng: number }[] = [];
    for (const p of data.points) {
      const candidates = tilesAround(p.lat, p.lng, AT_HOME_MILES).flatMap((t) => byTile.get(`${t.lat},${t.lon}`) ?? []);
      const best = largestHailNear(candidates, p.lat, p.lng, AT_HOME_MILES);
      if (best) hits.push({ id: p.id, ...best });
    }
    // Map layer: full-resolution 0.01° cells (no thinning, which widened paths by up to 3x).
    // With a viewport, the map gets exactly the viewed area (largest sizes kept if capped); otherwise the company area.
    const mapTiles = view?.tiles ?? tilesAround(data.center.lat, data.center.lng, COMPANY_AREA_MILES);
    const pool = mapTiles.flatMap((t) => byTile.get(`${t.lat},${t.lon}`) ?? []);
    const picked = data.bounds ? viewportCells(pool, data.bounds, MAP_CELL_CAP) : viewportCells(pool, { south: -90, west: -180, north: 90, east: 180 }, MAP_CELL_CAP);
    const mapCells = picked.cells;
    const truncated = picked.truncated || !!view?.clamped;
    return { cells: mapCells, truncated, hits, validAt, lastValidAt, stale, staleTiles: staleCount, error: stale ? "Radar hail is out of date; stale cells and address alerts are paused." : staleCount > 0 ? `${staleCount} radar hail ${staleCount === 1 ? "tile is" : "tiles are"} out of date; only fresh cells are shown.` : null as string | null };
  });

/** Two-year radar hail at one address from stored daily MRMS maps: largest size per day at home and within 1, 3, 10 miles. */
export const getMrmsHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { lat: number; lng: number }) => {
    const lat = Number(input?.lat), lng = Number(input?.lng);
    if (!validLatLng(lat, lng)) throw new Error("Bad point");
    return { lat, lng };
  })
  .handler(async ({ data, context }) => {
    const since = new Date(Date.now() - 731 * 86400_000).toISOString().slice(0, 10);
    const events: { date: string; kind: "hail"; size: number; miles: number; place: string; source: "radar" }[] = [];
    for (const { day, bands } of await mrmsDayBands(context.supabase, data.lat, data.lng)) {
      // Smoothed, calibrated size per band (see hail-calibrate.ts); one event per band at the band's edge.
      bands.forEach((size, i) => { if (size != null) events.push({ date: `${day} 12:00`, kind: "hail", size, miles: HAIL_BANDS_MILES[i]!, place: "Adjusted radar estimate (NOAA MRMS, smoothed and scaled — not a NOAA measurement)", source: "radar" }); });
    }
    const { data: days, error } = await context.supabase.from("hail_ingest").select("day").in("status", ["done", "v2"]).gte("day", since).limit(1000);
    if (error) { console.error(error); throw new Error("Stored radar coverage unavailable"); }
    return { events, loadedDays: (days ?? []).map((d) => d.day), warning: null as string | null };
  });

/** "Show me where to knock": hail-hit neighborhoods near the company whose insurance claim window is about to close. */
export const getKnockZones = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { lat: number; lng: number; miles?: number; claimMonths?: number; warnDays?: number }) => {
    const lat = Number(input?.lat), lng = Number(input?.lng);
    if (!validLatLng(lat, lng)) throw new Error("Bad point");
    const clamp = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
    return { lat, lng, miles: clamp(input.miles, 5, 75, 30), claimMonths: clamp(input.claimMonths, 6, 24, 12), warnDays: clamp(input.warnDays, 14, 180, 120) };
  })
  .handler(async ({ data, context }) => {
    const { knockZones, addMonths } = await import("@/lib/knock-zones");
    const today = new Date().toISOString().slice(0, 10);
    // Storm days whose deadline lands between today and today + warnDays.
    const from = addMonths(today, -data.claimMonths);
    const to = new Date(Date.parse(`${from}T12:00:00Z`) + data.warnDays * 86400_000).toISOString().slice(0, 10);
    const byDay = new Map<string, HailCell[]>();
    for (const t of tilesAround(data.lat, data.lng, data.miles)) {
      const { data: rows, error } = await context.supabase.from("hail_tiles").select("day,cells").eq("tile_lat", t.lat).eq("tile_lon", t.lon).gte("day", from).lte("day", to).limit(1000);
      if (error) { console.error(error); continue; }
      for (const r of (rows ?? []) as { day: string; cells: unknown }[]) {
        const list = byDay.get(r.day) ?? [];
        for (const c of tileCells(t.lat, t.lon, fromHex(r.cells as string))) if (milesBetween(data.lat, data.lng, c.lat, c.lng) <= data.miles) list.push(c);
        byDay.set(r.day, list);
      }
    }
    const zones = knockZones([...byDay].map(([day, cells]) => ({ day, cells })), today, data.claimMonths, data.warnDays);
    return { zones: zones.slice(0, 40), from, to, today };
  });

/** Stored MRMS archive day (convective day D = 12:00 UTC D → 12:00 UTC D+1) for the viewed area; never live radar. */
export const getDayHail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { center: { lat: number; lng: number }; day: string; bounds?: ViewBounds }) => {
    const lat = Number(input?.center?.lat), lng = Number(input?.center?.lng);
    if (!validLatLng(lat, lng)) throw new Error("Bad center");
    if (typeof input?.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.day)) throw new Error("Bad day");
    return { center: { lat, lng }, day: input.day, bounds: cleanBounds(input.bounds) };
  })
  .handler(async ({ data, context }) => {
    const { data: status, error: statusError } = await context.supabase.from("hail_ingest").select("status").eq("day", data.day).maybeSingle();
    if (statusError) { console.error(statusError); return { cells: [] as HailCell[], truncated: false, available: false, reason: "Stored radar history could not be read." }; }
    if (!status || !["done", "v2"].includes(status.status)) {
      return { cells: [] as HailCell[], truncated: false, available: false, reason: status?.status === "missing" ? "NOAA has no MRMS archive file for this day." : "Radar history for this day has not been stored yet." };
    }
    const view = data.bounds ? tilesForBounds(data.bounds) : null;
    const tiles = view?.tiles ?? tilesAround(data.center.lat, data.center.lng, COMPANY_AREA_MILES);
    const lats = [...new Set(tiles.map((t) => t.lat))], lons = [...new Set(tiles.map((t) => t.lon))];
    const { data: rows, error } = await context.supabase.from("hail_tiles").select("tile_lat,tile_lon,cells").eq("day", data.day).in("tile_lat", lats).in("tile_lon", lons);
    if (error) { console.error(error); return { cells: [] as HailCell[], truncated: false, available: false, reason: "Stored radar history could not be read." }; }
    const wanted = new Set(tiles.map((t) => `${t.lat},${t.lon}`));
    const pool: HailCell[] = [];
    for (const r of rows ?? []) {
      if (!wanted.has(`${r.tile_lat},${r.tile_lon}`)) continue;
      // Stored history keeps small cells for calibration; the map uses the same ≥0.5" floor as live radar.
      for (const c of tileCells(r.tile_lat, r.tile_lon, fromHex(r.cells as unknown as string))) if (c.inches >= 0.5) pool.push(c);
    }
    const picked = viewportCells(pool, data.bounds ?? { south: -90, west: -180, north: 90, east: 180 }, MAP_CELL_CAP);
    return { cells: picked.cells, truncated: picked.truncated || !!view?.clamped, total: picked.total, available: true, reason: null as string | null };
  });
