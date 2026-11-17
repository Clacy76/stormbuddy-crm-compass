// Past precipitation-radar frames and provider-safe tile URLs.
// RainViewer supplies the actual observation timestamp for each frame; nowcast frames are intentionally excluded.
export interface RadarFrame { time: number; path: string }
export interface RadarCatalog { host: string; frames: RadarFrame[] }

export const RAINVIEWER_CATALOG_URL = "https://api.rainviewer.com/public/weather-maps.json";
export const RADAR_FRAME_LIMIT = 13;
export const RADAR_STALE_MINUTES = 25;
/** Current provider limit; higher requests return a HTTP-200 "Zoom Level Not Supported" image. */
export const RADAR_MAX_NATIVE_ZOOM = 7;
/** Manual playback avoids replacing visible frames continuously before uncached tiles finish. */
export const RADAR_AUTOPLAY_DEFAULT = false;

function validHost(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "rainviewer.com" || url.hostname.endsWith(".rainviewer.com"));
  } catch { return false; }
}

function validFrame(value: unknown, now: number): value is RadarFrame {
  if (!value || typeof value !== "object") return false;
  const f = value as Partial<RadarFrame>;
  return typeof f.time === "number" && Number.isFinite(f.time) && f.time > 0 && f.time * 1000 <= now + 5 * 60_000
    && typeof f.path === "string" && /^\/v2\/radar\/[a-z0-9]+\/?$/.test(f.path);
}

/** Parses only past frames, rejects unexpected hosts/paths, de-duplicates times and keeps the newest frames. */
export function parseRadarCatalog(input: unknown, now = Date.now(), limit = RADAR_FRAME_LIMIT): RadarCatalog {
  const root = input as { host?: unknown; radar?: { past?: unknown[] } } | null;
  if (!validHost(root?.host)) throw new Error("Radar catalog returned an untrusted tile host.");
  const byTime = new Map<number, RadarFrame>();
  for (const value of root?.radar?.past ?? []) {
    if (!validFrame(value, now)) continue;
    byTime.set(value.time, { time: value.time, path: value.path.replace(/\/$/, "") });
  }
  const frames = [...byTime.values()].sort((a, b) => a.time - b.time).slice(-Math.max(1, Math.floor(limit)));
  if (!frames.length) throw new Error("Radar catalog has no usable past frames.");
  return { host: root.host, frames };
}

/** Provider colour scheme 4 plus smoothing/snow options; this changes presentation, never radar values. */
export function radarTileUrl(host: string, frame: RadarFrame): string {
  if (!validHost(host) || !/^\/v2\/radar\/[a-z0-9]+$/.test(frame.path)) throw new Error("Invalid radar tile source.");
  return `${host}${frame.path}/256/{z}/{x}/{y}/4/1_1.png`;
}

export function radarIsStale(frame: RadarFrame | undefined, now = Date.now()): boolean {
  if (!frame) return true;
  const age = now - frame.time * 1000;
  return age > RADAR_STALE_MINUTES * 60_000 || age < -5 * 60_000;
}

export function radarUtcLabel(frame: RadarFrame): string {
  return new Date(frame.time * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export function radarLocalLabel(frame: RadarFrame): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(frame.time * 1000));
}
