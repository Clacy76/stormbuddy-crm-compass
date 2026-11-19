import { createServerFn } from "@tanstack/react-start";
import { alertGeometry, parseSpcCsv, spcReportUrl, validLatLng, type StormReport, type WeatherAlert } from "@/lib/noaa";
import { convectiveDay, reportObservedAt } from "@/lib/storm-sources";

const UA = "StormBuddy storm tracker (support@stormbuddy.co)";

// Public NOAA data: SPC preliminary storm reports for one convective day.
export const getStormReports = createServerFn({ method: "GET" })
  .inputValidator((input: { day: string }) => {
    const day = String(input?.day ?? "today");
    if (day !== "today" && day !== "yesterday" && !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Invalid day");
    return { day };
  })
  .handler(async ({ data }): Promise<{ reports: StormReport[]; error: string | null }> => {
    try {
      const reportDay = convectiveDay(data.day);
      const res = await fetch(spcReportUrl(reportDay), { headers: { "User-Agent": UA } });
      if (res.status === 404) return { reports: [], error: "NOAA has no report file for that date yet." };
      if (!res.ok) { console.error("SPC fetch failed", res.status); return { reports: [], error: `NOAA storm reports unavailable (${res.status}).` }; }
      return { reports: parseSpcCsv(await res.text()).map((r) => ({ ...r, observedAt: reportObservedAt(r.time, reportDay) })), error: null };
    } catch (e) {
      console.error("SPC fetch error", e);
      return { reports: [], error: "Couldn't reach NOAA storm reports." };
    }
  });

const EVENTS = ["Tornado Warning", "Severe Thunderstorm Warning", "Tornado Watch", "Severe Thunderstorm Watch", "Flash Flood Warning"];

// Public NOAA data: active National Weather Service severe alerts nationwide.
export const getActiveAlerts = createServerFn({ method: "GET" }).handler(async (): Promise<{ alerts: WeatherAlert[]; error: string | null }> => {
  try {
    const url = `https://api.weather.gov/alerts/active?status=actual&event=${encodeURIComponent(EVENTS.join(","))}`;
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/geo+json" } });
    if (!res.ok) { console.error("NWS fetch failed", res.status, await res.text()); return { alerts: [], error: `NWS alerts unavailable (${res.status}).` }; }
    const json = (await res.json()) as { features?: Array<{ id: string; geometry: { type: string; coordinates: unknown } | null; properties: Record<string, unknown> }> };
    const alerts: WeatherAlert[] = (json.features ?? []).map((f) => {
      const { polygons, polygonHoles } = alertGeometry(f.geometry);
      const p = f.properties;
      const codes = (p["geocode"] as { UGC?: string[] } | undefined)?.UGC ?? [];
      const web = typeof p["web"] === "string" ? p["web"] : "";
      let sourceUrl = "https://www.weather.gov/";
      try { const u = new URL(web); if (u.protocol === "https:" && (u.hostname === "weather.gov" || u.hostname.endsWith(".weather.gov"))) sourceUrl = u.toString(); } catch { /* use the official home page */ }
      return { id: f.id, event: String(p["event"] ?? ""), headline: String(p["headline"] ?? ""), areaDesc: String(p["areaDesc"] ?? ""), expires: String(p["expires"] ?? ""), polygons, polygonHoles,
        sent: String(p["sent"] ?? ""), onset: String(p["onset"] ?? ""), states: [...new Set(codes.map((c) => c.slice(0, 2)))], sourceUrl };
    });
    const now = Date.now();
    return { alerts: alerts.filter((a) => !Number.isFinite(Date.parse(a.expires)) || Date.parse(a.expires) > now), error: null };
  } catch (e) {
    console.error("NWS fetch error", e);
    return { alerts: [], error: "Couldn't reach the National Weather Service." };
  }
});

export interface ForecastPeriod { name: string; temp: number; unit: string; short: string; isDaytime: boolean; precip: number | null; wind: string }

// Public NOAA data: NWS forecast for one point (used for the dashboard weather card).
export const getForecast = createServerFn({ method: "GET" })
  .inputValidator((input: { lat: number; lng: number }) => {
    const lat = Number(input?.lat); const lng = Number(input?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error("Invalid point");
    return { lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) };
  })
  .handler(async ({ data }): Promise<{ periods: ForecastPeriod[]; error: string | null }> => {
    try {
      const headers = { "User-Agent": UA, Accept: "application/geo+json" };
      const pt = await fetch(`https://api.weather.gov/points/${data.lat},${data.lng}`, { headers });
      if (!pt.ok) return { periods: [], error: `NWS forecast unavailable (${pt.status}).` };
      const url = ((await pt.json()) as { properties?: { forecast?: string } }).properties?.forecast;
      if (!url) return { periods: [], error: "No NWS forecast for this location." };
      const fc = await fetch(url, { headers });
      if (!fc.ok) return { periods: [], error: `NWS forecast unavailable (${fc.status}).` };
      const json = (await fc.json()) as { properties?: { periods?: Array<Record<string, unknown>> } };
      const periods = (json.properties?.periods ?? []).slice(0, 10).map((p) => ({
        name: String(p["name"] ?? ""), temp: Number(p["temperature"] ?? 0), unit: String(p["temperatureUnit"] ?? "F"),
        short: String(p["shortForecast"] ?? ""), isDaytime: Boolean(p["isDaytime"]), wind: String(p["windSpeed"] ?? ""),
        precip: (p["probabilityOfPrecipitation"] as { value?: number | null } | undefined)?.value ?? null,
      }));
      return { periods, error: null };
    } catch (e) {
      console.error("NWS forecast error", e);
      return { periods: [], error: "Couldn't reach the National Weather Service." };
    }
  });

// Two years of NWS local storm reports (hail/wind/tornado) near one point, via Iowa Environmental Mesonet.
export const getStormHistory = createServerFn({ method: "POST" })
  .inputValidator((input: { lat: number; lng: number }) => {
    const lat = Number(input?.lat), lng = Number(input?.lng);
    if (!validLatLng(lat, lng)) throw new Error("Bad point");
    return { lat, lng };
  })
  .handler(async ({ data }) => {
    const { parseLsrHistory, parseRadarHail, HISTORY_YEARS, HISTORY_RADIUS_MILES } = await import("@/lib/storm-history");
    const to = new Date(); const from = new Date(to); from.setUTCFullYear(to.getUTCFullYear() - HISTORY_YEARS);
    const iso = (d: Date) => d.toISOString().slice(0, 16) + "Z";
    const base = { from: iso(from).slice(0, 10), to: iso(to).slice(0, 10), radius: HISTORY_RADIUS_MILES };
    let reports: ReturnType<typeof parseLsrHistory> = [];
    let warning: string | null = null;
    try {
      const rev = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${data.lat}&lon=${data.lng}&format=json&zoom=5&addressdetails=1`, { headers: { "User-Agent": UA } });
      const j = rev.ok ? ((await rev.json()) as { address?: { "ISO3166-2-lvl4"?: string } }) : {};
      const state = j.address?.["ISO3166-2-lvl4"]?.replace("US-", "");
      if (!state || state.length !== 2) warning = "Local NWS report history is unavailable because the state could not be determined; NCEI radar history was still checked.";
      else {
        const res = await fetch(`https://mesonet.agron.iastate.edu/cgi-bin/request/gis/lsr.py?sts=${iso(from)}&ets=${iso(to)}&state=${state}&fmt=csv`, { headers: { "User-Agent": UA } });
        if (!res.ok) { console.error("LSR history failed", res.status); warning = "Local NWS report history is unavailable; NCEI radar history was still checked."; }
        else reports = parseLsrHistory(await res.text(), data.lat, data.lng);
      }
    } catch (e) {
      console.error("LSR history error", e);
      warning = "Local NWS report history is unavailable; NCEI radar history was still checked.";
    }

    // NCEI radar history is independent of geocoding and the local-report archive.
    const dLat = 0.16, dLng = Math.min(180, 0.16 / Math.max(0.01, Math.cos((data.lat * Math.PI) / 180)));
    const bbox = [data.lng - dLng, data.lat - dLat, data.lng + dLng, data.lat + dLat].map((n) => n.toFixed(3)).join(",");
    const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
    const windows: string[] = [];
    for (let t = from.getTime(); t < to.getTime(); t += 31 * 86400_000) windows.push(`${ymd(new Date(t))}:${ymd(new Date(Math.min(t + 31 * 86400_000, to.getTime())))}`);
    const radar: ReturnType<typeof parseRadarHail> = [];
    let radarFailed = 0;
    const month = async (w: string) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const r = await fetch(`https://www.ncei.noaa.gov/swdiws/csv/nx3hail/${w}?bbox=${bbox}`, { headers: { "User-Agent": UA } });
          const text = r.ok ? await r.text() : "";
          if (text.startsWith("ZTIME") || text.includes("count,")) { radar.push(...parseRadarHail(text, data.lat, data.lng)); return; }
        } catch { /* retry */ }
        await new Promise((ok) => setTimeout(ok, 800 * (attempt + 1)));
      }
      radarFailed++;
    };
    for (let i = 0; i < windows.length; i += 3) await Promise.all(windows.slice(i, i + 3).map(month));
    const events = [...reports.map((e) => ({ ...e, source: "report" as const })), ...radar].sort((a, b) => b.date.localeCompare(a.date));
    return { ...base, events, error: null, warning, radarFailed };
  });
