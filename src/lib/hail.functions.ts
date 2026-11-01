import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fromHex, tileCells, tilesAround, type HailCell } from "@/lib/mrms";
import { milesBetween } from "@/lib/noaa";
import { calibratedBands, HAIL_BANDS_MILES, SMOOTH_SIGMA_CELLS } from "@/lib/hail-calibrate";

/** Hail within this distance of a home counts as hitting that roof. */
export const AT_HOME_MILES = 0.5;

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
    const { data: rows, error } = await context.supabase.from("hail_live").select("tile_lat,tile_lon,cells,valid_at").in("tile_lat", lats);
    if (error) { console.error(error); return { cells: [], hits: [], validAt: null, error: "Live hail unavailable." }; }
    const byTile = new Map<string, HailCell[]>();
    let validAt: string | null = null;
    for (const r of rows ?? []) {
      const k = `${r.tile_lat},${r.tile_lon}`; if (!keys.has(k)) continue;
      byTile.set(k, tileCells(r.tile_lat, r.tile_lon, fromHex(r.cells as unknown as string)));
      validAt = r.valid_at;
    }
    const hits: { id: string; inches: number; miles: number }[] = [];
    for (const p of data.points) {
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
    return { cells: [...thin.values()].slice(0, 20000), hits, validAt, error: null as string | null };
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
    // Cover 10 miles plus the smoothing margin so hail paths at the edge are read correctly.
    const tiles = tilesAround(data.lat, data.lng, 10 + SMOOTH_SIGMA_CELLS * 3 * 0.7);
    const byDay = new Map<string, HailCell[]>();
    for (const t of tiles) {
      const { data: rows, error } = await context.supabase.from("hail_tiles").select("day,cells").eq("tile_lat", t.lat).eq("tile_lon", t.lon).gte("day", since).limit(1000);
      if (error) { console.error(error); continue; }
      for (const r of rows ?? []) {
        const list = byDay.get(r.day) ?? [];
        for (const c of tileCells(t.lat, t.lon, fromHex(r.cells as unknown as string))) if (Math.abs(c.lat - data.lat) < 0.25 && Math.abs(c.lng - data.lng) < 0.3) list.push(c);
        byDay.set(r.day, list);
      }
    }
    const events: { date: string; kind: "hail"; size: number; miles: number; place: string; source: "radar" }[] = [];
    for (const [day, cells] of byDay) {
      // Smoothed, calibrated size per band (see hail-calibrate.ts); one event per band at the band's edge.
      calibratedBands(cells, data.lat, data.lng).forEach((size, i) => { if (size != null) events.push({ date: `${day} 12:00`, kind: "hail", size, miles: HAIL_BANDS_MILES[i]!, place: "Radar hail map (MRMS)", source: "radar" }); });
    }
    const { data: days } = await context.supabase.from("hail_ingest").select("day").in("status", ["done", "v2"]).gte("day", since).limit(1000);
    return { events, loadedDays: (days ?? []).map((d) => d.day) };
  });
