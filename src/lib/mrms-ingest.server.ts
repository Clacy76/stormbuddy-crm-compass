import { archiveUrl, archiveValidAt, decodeMeshTiles, LIVE_URL, toHex } from "@/lib/mrms";
import { HISTORY_MIN_INCHES } from "@/lib/hail-calibrate";

/** Ingest status for days stored with the small-hail cells the calibrated history needs; older "done" days get re-read. */
export const DAY_STATUS = "v2";

const UA = "StormBuddy hail tracker (support@stormbuddy.co)";
export const HISTORY_DAYS = 731;

class SourceHttpError extends Error { constructor(readonly status: number) { super(`MRMS download ${status}`); } }

async function download(url: string) {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new SourceHttpError(res.status);
  return new Uint8Array(await res.arrayBuffer());
}

async function writeDayStatus(db: Admin, day: string, status: string, cells: number) {
  const { error } = await db.from("hail_ingest").upsert({ day, status, cells, updated_at: new Date().toISOString() });
  if (error) throw error;
}

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];

/** Refreshes the rolling 24-hour live hail layer. */
export async function ingestLive(db: Admin) {
  const { tiles, cells, validAt } = await decodeMeshTiles(await download(LIVE_URL));
  // Fail closed on freshness: a successful download must not make an old product look newly observed.
  if (!validAt) throw new Error("MRMS source reference time missing or invalid");
  const valid_at = validAt;
  const rows = [...tiles].map(([k, v]) => { const [a, o] = k.split(",").map(Number); return { tile_lat: a!, tile_lon: o!, cells: toHex(v), valid_at }; });
  for (let i = 0; i < rows.length; i += 100) { const { error } = await db.from("hail_live").upsert(rows.slice(i, i + 100)); if (error) throw error; }
  const { error } = await db.from("hail_live").delete().lt("valid_at", valid_at);
  if (error) throw error;
  return { cells, tiles: rows.length, validAt: valid_at };
}

/** Stores one convective day's 24-hour max hail. */
export async function ingestDay(db: Admin, day: string) {
  let tiles: Map<string, number[]>, cells = 0;
  try {
    let validAt: string | null;
    ({ tiles, cells, validAt } = await decodeMeshTiles(await download(archiveUrl(day)), HISTORY_MIN_INCHES));
    if (validAt !== archiveValidAt(day)) throw new Error("MRMS archive reference time does not match the requested convective day");
  } catch (e) {
    // Only an authoritative 404 is a known gap. Timeouts/500s/corrupt products remain eligible next run.
    if (e instanceof SourceHttpError && e.status === 404) await writeDayStatus(db, day, "missing", 0);
    return { day, error: String(e), retry: !(e instanceof SourceHttpError && e.status === 404) };
  }
  const rows = [...tiles].map(([k, v]) => { const [a, o] = k.split(",").map(Number); return { day, tile_lat: a!, tile_lon: o!, cells: toHex(v) }; });
  for (let i = 0; i < rows.length; i += 100) { const { error } = await db.from("hail_tiles").upsert(rows.slice(i, i + 100)); if (error) throw error; }
  await writeDayStatus(db, day, DAY_STATUS, cells);
  return { day, cells };
}

/** Next day to fill: yesterday first (once NOAA's 12Z file exists), then walk back two years. */
export async function nextMissingDay(db: Admin): Promise<string | null> {
  const now = new Date();
  const latest = new Date(now.getTime() - 13 * 3600_000); latest.setUTCDate(latest.getUTCDate() - 1); // day whose 12Z+1 file is out
  const { data, error } = await db.from("hail_ingest").select("day").in("status", [DAY_STATUS, "missing"]).gte("day", new Date(latest.getTime() - HISTORY_DAYS * 86400_000).toISOString().slice(0, 10));
  if (error) throw new Error(`Could not read hail ingestion history: ${error.message}`);
  const have = new Set((data ?? []).map((r) => r.day));
  for (let k = 0; k < HISTORY_DAYS; k++) {
    const d = new Date(latest.getTime() - k * 86400_000).toISOString().slice(0, 10);
    if (!have.has(d)) return d;
  }
  return null;
}
