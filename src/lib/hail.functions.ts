import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fromHex, tileCells, tilesAround, type HailCell } from "@/lib/mrms";
import { milesBetween } from "@/lib/noaa";
import { HAIL_BANDS_MILES } from "@/lib/hail-calibrate";
import { mrmsDayBands } from "@/lib/hail-history";

/** Radar hail estimated within this distance of a home is flagged as "near" it (a radar estimate, not a confirmed roof hit). */
export const AT_HOME_MILES = 0.5;
/** Live radar older than this is treated as stale: no address flags are produced. */
export const LIVE_MAX_AGE_MINUTES = 90;

export function isLiveStale(validAt: string | null, now = Date.now()) {
  if (!validAt) return true;
  const t = new Date(validAt).getTime();
  return !Number.isFinite(t) || now - t > LIVE_MAX_AGE_MINUTES * 60_000;
}

/** Live radar hail (last 24h, NOAA MRMS): map cells around the company area plus the size at each watched home. */
export const getLiveHail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { center: { lat: number; lng: number }; points: { id: string; lat: number; lng: number }[] }) => {
    const ok = (p: { lat: number; lng: number }) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
    if (!ok(input?.center)) throw new Error("Bad center");
    const points = (Array.isArray(input.points) ? input.points : []).filter(ok).slice(0, 2000).map((p) => ({ id: String(p.id).slice(0, 80), lat: p.lat, lng: p.lng }));
    return { center: { lat: input.center.lat, lng: input.center.lng }, points };
  })
  .handler(async ({ data, context }) => {
    const keys = new Map<string, { lat: number; lon: number }>();
    for (const t of tilesAround(data.center.lat, data.center.lng, 250)) keys.set(`${t.lat},${t.lon}`, t);
    for (const p of data.points) for (const t of tilesAround(p.lat, p.lng, AT_HOME_MILES)) keys.set(`${t.lat},${t.lon}`, t);
    const lats = [...new Set([...keys.values()].map((k) => k.lat))];
    const lons = [...new Set([...keys.values()].map((k) => k.lon))];
    const { data: rows, error } = await context.supabase.from("hail_live").select("tile_lat,tile_lon,cells,valid_at").in("tile_lat", lats).in("tile_lon", lons);
    if (error) { console.error(error); return { cells: [], hits: [], validAt: null, stale: true, error: "Live hail unavailable." }; }
    const byTile = new Map<string, HailCell[]>();
    let validAt: string | null = null;
    for (const r of rows ?? []) {
      const k = `${r.tile_lat},${r.tile_lon}`; if (!keys.has(k)) continue;
      byTile.set(k, tileCells(r.tile_lat, r.tile_lon, fromHex(r.cells as unknown as string)));
      if (!validAt || r.valid_at > validAt) validAt = r.valid_at;
    }
    const stale = isLiveStale(validAt);
    const hits: { id: string; inches: number; miles: number }[] = [];
    if (!stale) for (const p of data.points) {
      let best: { inches: number; miles: number } | null = null;
      for (const t of tilesAround(p.lat, p.lng, AT_HOME_MILES)) for (const c of byTile.get(`${t.lat},${t.lon}`) ?? []) {
        const m = milesBetween(p.lat, p.lng, c.lat, c.lng);
        if (m <= AT_HOME_MILES && (!best || c.inches > best.inches)) best = { inches: c.inches, miles: m };
      }
      if (best) hits.push({ id: p.id, ...best });
    }
    // Map layer: thin to a 0.03° grid (max size kept) so the browser stays fast.
    const thin = new Map<string, HailCell>();
    for (const t of tilesAround(data.center.lat, data.center.lng, 250)) for (const c of byTile.get(`${t.lat},${t.lon}`) ?? []) {
      const k = `${Math.round(c.lat / 0.03)},${Math.round(c.lng / 0.03)}`; const o = thin.get(k);
      if (!o || c.inches > o.inches) thin.set(k, c);
    }
    return { cells: [...thin.values()].slice(0, 20000), hits, validAt, stale, error: stale ? "Live radar hail is out of date; address alerts are paused." : null as string | null };
  });

/** Two-year radar hail at one address from stored daily MRMS maps: largest size per day at home and within 1, 3, 10 miles. */
export const getMrmsHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { lat: number; lng: number }) => {
    const lat = Number(input?.lat), lng = Number(input?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error("Bad point");
    return { lat, lng };
  })
  .handler(async ({ data, context }) => {
    const since = new Date(Date.now() - 731 * 86400_000).toISOString().slice(0, 10);
    const events: { date: string; kind: "hail"; size: number; miles: number; place: string; source: "radar" }[] = [];
    for (const { day, bands } of await mrmsDayBands(context.supabase, data.lat, data.lng)) {
      // Smoothed, calibrated size per band (see hail-calibrate.ts); one event per band at the band's edge.
      bands.forEach((size, i) => { if (size != null) events.push({ date: `${day} 12:00`, kind: "hail", size, miles: HAIL_BANDS_MILES[i]!, place: "Adjusted radar estimate (NOAA MRMS, smoothed and scaled — not a NOAA measurement)", source: "radar" }); });
    }
    const { data: days } = await context.supabase.from("hail_ingest").select("day").in("status", ["done", "v2"]).gte("day", since).limit(1000);
    return { events, loadedDays: (days ?? []).map((d) => d.day) };
  });

/** "Show me where to knock": hail-hit neighborhoods near the company whose insurance claim window is about to close. */
export const getKnockZones = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { lat: number; lng: number; miles?: number; claimMonths?: number; warnDays?: number }) => {
    const lat = Number(input?.lat), lng = Number(input?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error("Bad point");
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
