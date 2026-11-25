import { cellBounds } from "@/lib/hail-cells";
import { formatLocalDateTime, formatMagnitude, validLatLng, type ReportKind, type StormReport, type WeatherAlert } from "@/lib/noaa";
import { parseWeatherFocusMode, weatherModeForKind, type WeatherFocusMode } from "@/lib/storm-weather";

export type StormFocusSource = "radar" | "spotter" | "simulated" | "mixed";
export type StormFocusBounds = [[number, number], [number, number]];

export interface StormFocusQuery {
  lat: number;
  lng: number;
  zoom: number;
  day?: "today" | "yesterday" | string;
  source?: StormFocusSource;
  event?: string;
  kind?: ReportKind;
  weather?: WeatherFocusMode;
  at?: string;
  title?: string;
  bounds?: string;
}

const text = (value: unknown, max: number) => typeof value === "string" && value.length > 0 ? value.slice(0, max) : undefined;
const validDay = (value: unknown) => value === "today" || value === "yesterday" || (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) ? value as string : undefined;
const validTime = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : undefined;

/** Replace one selected event without carrying the previous event's geometry or identity. */
export function withoutStormEventFocus<T extends Record<string, unknown>>(previous: T) {
  const next: Record<string, unknown> = { ...previous };
  for (const key of ["lat", "lng", "zoom", "day", "source", "event", "kind", "weather", "at", "title", "bounds"]) delete next[key];
  return next;
}

export function focusEvidenceLabel(source: StormFocusSource | "nws" | undefined, hasBounds: boolean) {
  if (source === "spotter") return hasBounds
    ? "Report bounding box only — this is not a verified damage footprint."
    : "Report point only — the source supplies coordinates, not a verified damage footprint. The circle is a selection marker.";
  if (source === "radar") return hasBounds
    ? "Radar detection bounds only — not an observed storm track or damage footprint."
    : "Radar detection point only — a modeled estimate, not a measured storm path.";
  if (source === "nws") return hasBounds
    ? "Displayed NWS alert bounds — an official warning area, not a damage footprint."
    : "NWS alert point only — no warning polygon is available for this focus.";
  return null;
}

export function stormReportEventId(report: StormReport) {
  if (report.eventId) return report.eventId;
  const source = report.source ?? (report.location === "Simulated storm" ? "simulated" : "spotter");
  return [source, report.kind, report.time, report.lat.toFixed(5), report.lng.toFixed(5), report.observedAt ?? ""].join(":");
}

function encodeBounds(bounds: StormFocusBounds | undefined) {
  return bounds ? bounds.flat().map((n) => n.toFixed(5)).join(",") : undefined;
}

export function decodeStormFocusBounds(value: unknown): StormFocusBounds | undefined {
  if (typeof value !== "string") return undefined;
  const parts = value.split(",").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return undefined;
  const [south, west, north, east] = parts as [number, number, number, number];
  if (!validLatLng(south, west) || !validLatLng(north, east) || south > north || west > east) return undefined;
  return [[south, west], [north, east]];
}

/** Preserve the selected observation—not a generic map or substituted property location. */
export function stormFocusSearch(report: StormReport): StormFocusQuery {
  const source = report.source ?? (report.location === "Simulated storm" ? "simulated" : "spotter");
  const bounds = report.bounds ?? (source === "radar" ? cellBounds(report) : undefined);
  const at = validTime(report.observedAt);
  const weather = weatherModeForKind(report.kind);
  const encodedBounds = encodeBounds(bounds);
  return {
    lat: report.lat,
    lng: report.lng,
    zoom: 12,
    day: validDay(report.day) ?? "today",
    source,
    event: stormReportEventId(report).slice(0, 300),
    kind: report.kind,
    ...(weather ? { weather } : {}),
    ...(at ? { at } : {}),
    title: `${formatMagnitude(report)} · ${report.location}${report.state ? `, ${report.state}` : ""}`.slice(0, 180),
    ...(encodedBounds ? { bounds: encodedBounds } : {}),
  };
}

/** MRMS 24-hour products carry an end (reference) time; hail may have fallen anywhere in the preceding 24 hours. */
export function sourceTimeLabel(source: StormFocusSource | undefined, at: string | undefined) {
  if (!at || !Number.isFinite(Date.parse(at))) return "Source time unavailable";
  if (source !== "radar") return `Source time ${formatLocalDateTime(at)}`;
  const start = new Date(Date.parse(at) - 24 * 3600_000).toISOString();
  return `Observation window ${formatLocalDateTime(start)} – ${formatLocalDateTime(at)} (product end time, not the hail time)`;
}

/** Build the same selected-event map state for deep links and in-page report lists. */
export function stormQueryMapFocus(query: Partial<StormFocusQuery> & { lat: number; lng: number }, key: number) {
  const bounds = decodeStormFocusBounds(query.bounds);
  const sourceLabel = query.source === "radar"
    ? "NOAA MRMS rolling 24-hour maximum estimate · not a spotter report or verified damage"
    : query.source === "simulated"
      ? "SIMULATED TEST · not a real storm"
      : query.source === "mixed"
        ? "Mixed hail overview · each area retains its own source; points and estimates remain distinct"
        : "NOAA SPC preliminary ground report";
  const overview = typeof query.event === "string" && query.event.startsWith("hail-overview:");
  const geometry = overview && bounds
    ? "Camera view spanning separate detections only; this box is not one storm, a storm track or an affected area."
    : query.source === "mixed" && bounds
    ? "Overview camera bounds fit the supplied report points and radar detection bounds; points and bounding boxes are not damage footprints."
    : bounds && query.source === "radar"
      ? "Fitted to the supplied radar detection bounds; no storm track or damage footprint inferred."
      : !bounds
        ? "Fixed-size report point; no affected-area polygon inferred."
        : null;
  const detail = [sourceLabel, sourceTimeLabel(query.source, query.at), geometry].filter(Boolean).join(" · ");
  const weatherMode = parseWeatherFocusMode(query.weather) ?? weatherModeForKind(query.kind);
  return {
    lat: query.lat,
    lng: query.lng,
    zoom: query.zoom ?? 12,
    key,
    ...(bounds ? { bounds } : {}),
    title: query.title ?? "Selected storm report",
    detail,
    eventId: query.event ?? `point:${query.lat}:${query.lng}:${query.at ?? ""}`,
    ...(query.source ? { source: query.source } : {}),
    ...(weatherMode ? { weatherMode } : {}),
  };
}

export function stormReportMapFocus(report: StormReport, key: number) {
  return stormQueryMapFocus(stormFocusSearch(report), key);
}

/** Fit only official NWS geometry and make the selected warning's source/expiry explicit. */
export function stormAlertMapFocus(alert: WeatherAlert, key: number) {
  const bounds = alert.polygons.flat().filter((point) => validLatLng(point[0], point[1]));
  if (!bounds.length) return null;
  const south = Math.min(...bounds.map((point) => point[0])), west = Math.min(...bounds.map((point) => point[1]));
  const north = Math.max(...bounds.map((point) => point[0])), east = Math.max(...bounds.map((point) => point[1]));
  return {
    lat: (south + north) / 2,
    lng: (west + east) / 2,
    zoom: 12,
    key,
    bounds,
    eventId: alert.id,
    source: "nws" as const,
    title: `${alert.event} · ${alert.areaDesc}`,
    detail: `NWS warning/watch · expires ${formatLocalDateTime(alert.expires)} · Fit uses the official geometry bounds; outlined areas are the supplied NWS polygons.`,
  };
}

/** Validate and bound every untrusted deep-link field before it reaches map state. */
export function parseStormFocusSearch(search: Record<string, unknown> | StormFocusQuery): Partial<StormFocusQuery> {
  const lat = Number(search["lat"]), lng = Number(search["lng"]);
  if (!validLatLng(lat, lng)) return {};
  const rawZoom = Number(search["zoom"]);
  const source = text(search["source"], 20);
  const kind = text(search["kind"], 20);
  const day = validDay(search["day"]);
  const event = text(search["event"], 300);
  const at = validTime(search["at"]);
  const title = text(search["title"], 180);
  const bounds = encodeBounds(decodeStormFocusBounds(search["bounds"]));
  const weather = parseWeatherFocusMode(search["weather"]);
  return {
    lat,
    lng,
    zoom: Number.isFinite(rawZoom) ? Math.max(3, Math.min(18, rawZoom)) : 12,
    ...(day ? { day } : {}),
    ...(source === "radar" || source === "spotter" || source === "simulated" || source === "mixed" ? { source } : {}),
    ...(event ? { event } : {}),
    ...(kind === "hail" || kind === "wind" || kind === "tornado" ? { kind } : {}),
    ...(weather ? { weather } : {}),
    ...(at ? { at } : {}),
    ...(title ? { title } : {}),
    ...(bounds ? { bounds } : {}),
  };
}
