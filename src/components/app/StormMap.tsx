import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CloudHail, Layers3, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { getDayHail, getLiveHail } from "@/lib/hail.functions";
import { HAIL_SCALE, hailBand } from "@/lib/hail-colors";
import { archiveDayLabel, cellLookup, cellRuns, footprintEdges, mainSwathExtent, radarPeriodLabel, type ViewBounds } from "@/lib/hail-cells";
import type { Layer, LayerGroup, Map as LeafletMap, Marker, TileLayer } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { HailCell } from "@/lib/mrms";
import { formatLocalDateTime, formatMagnitude, formatReportDateTime, validLatLng, type StormReport, type WeatherAlert } from "@/lib/noaa";
import { alertIsExpired } from "@/lib/storm-sources";
import { parseRadarCatalog, radarIsStale, radarLocalLabel, radarTileUrl, radarUtcLabel, RADAR_AUTOPLAY_DEFAULT, RADAR_MAX_NATIVE_ZOOM, RAINVIEWER_CATALOG_URL, type RadarCatalog } from "@/lib/radar";
import { reportsForWeatherMode, weatherLayerVisibility, type WeatherFocusMode } from "@/lib/storm-weather";
import { focusEvidenceLabel, stormReportEventId } from "@/lib/storm-focus";

export interface MapPin { id: string; name: string; address: string; lat: number; lng: number; marker: string; markerClass: string; hit?: { report: StormReport; miles: number } | undefined; /** Glyph for a pin that isn't a lead, e.g. a checked address. */ icon?: string | undefined; /** Replaces the "Monitored · no hail nearby" tooltip line. */ statusText?: string | undefined; /** Sales rep who picked this home, plus their color and initials chip. */ rep?: string | undefined; repColor?: string | undefined; repInitials?: string | undefined }
export interface StormMapFocus { lat: number; lng: number; zoom: number; key: number; bounds?: [number,number][]; eventId?: string; source?: "radar" | "spotter" | "simulated" | "mixed" | "nws"; weatherMode?: WeatherFocusMode; title?: string; detail?: string }

type Leaflet = typeof import("leaflet");
type BaseName = "Terrain" | "Light" | "Street" | "Satellite + labels" | "Dark";
interface MapBundle {
  L: Leaflet;
  map: LeafletMap;
  bases: Record<BaseName, Layer>;
  hail: LayerGroup;
  warnings: LayerGroup;
  reports: LayerGroup;
  pins: LayerGroup;
  focus: LayerGroup;
}

const BASE_NAMES: BaseName[] = ["Terrain", "Light", "Street", "Satellite + labels", "Dark"];
const RADAR_OPACITY = 0.82;

/** Shared Storm Center / Command Center weather map. Leaflet and provider catalogs load only after hydration. */
export function StormMap({ reports, alerts, pins, focus, home, height = 520, onPick, onSelectPin, onReady, onClearFocus, onWeatherModeChange, liveHail = [], weatherMode = "all", hailDay }: { hailDay?: string | undefined; onPick?: (lat: number, lng: number) => void; onSelectPin?: (pin: MapPin) => void; onReady?: () => void; onClearFocus?: () => void; onWeatherModeChange?: (mode: WeatherFocusMode) => void; liveHail?: HailCell[]; reports: StormReport[]; alerts: WeatherAlert[]; pins: MapPin[]; focus: StormMapFocus | null; home?: { lat: number; lng: number; address: string }; height?: number | string; weatherMode?: WeatherFocusMode }) {
  const element = useRef<HTMLDivElement>(null);
  const [bundle, setBundle] = useState<MapBundle | null>(null);
  const radarRef = useRef<TileLayer | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const hailRendererRef = useRef<import("leaflet").Canvas | null>(null);
  const [baseName, setBaseName] = useState<BaseName>("Terrain");
  const [showPrecip, setShowPrecip] = useState(true);
  const [showHail, setShowHail] = useState(true);
  const [showReports, setShowReports] = useState(true);
  const [showWarnings, setShowWarnings] = useState(true);
  const [showPins, setShowPins] = useState(true);
  const [layersOpen, setLayersOpen] = useState(false);
  const [keyOpen, setKeyOpen] = useState(false);
  const [themeVersion, setThemeVersion] = useState(0);
  const [clock, setClock] = useState(() => Date.now());
  const [hoverHail, setHoverHail] = useState(0);
  const hoverLookupRef = useRef<(lat: number, lng: number) => number>(() => 0);
  const fittedRef = useRef(false);
  const raisedIdRef = useRef<string | null>(null);
  const focusRef = useRef(focus); focusRef.current = focus;
  const weatherModeRef = useRef(weatherMode); weatherModeRef.current = weatherMode;
  // A past date shows only that date's stored hail: today's rain radar would be clutter from a different day.
  const hailHistorical = !!hailDay && /^\d{4}-\d{2}-\d{2}$/.test(hailDay);
  const chosenLayers = weatherLayerVisibility(weatherMode, { precipitation: showPrecip, hailEstimates: showHail, reports: showReports, warnings: showWarnings });
  const layerVisibility = hailHistorical ? { ...chosenLayers, precipitation: false } : chosenLayers;
  const visibleReports = useMemo(() => reportsForWeatherMode(reports, weatherMode), [reports, weatherMode]);
  const visibleAlerts = useMemo(() => weatherMode === "all" ? alerts : [], [alerts, weatherMode]);
  const focusedReport = focus?.eventId ? visibleReports.find((report) => stormReportEventId(report) === focus.eventId) : undefined;
  const focusEvidence = focusEvidenceLabel(focusedReport?.source ?? focus?.source, !!(focusedReport?.bounds ?? focus?.bounds));
  const fittedFocusRef = useRef<unknown>(null);
  const pickRef = useRef(onPick); pickRef.current = onPick;
  const selectRef = useRef(onSelectPin); selectRef.current = onSelectPin;
  const readyRef = useRef(onReady); readyRef.current = onReady;
  const viewRef = useRef<{ center: [number, number]; zoom: number }>(home ? { center: [home.lat, home.lng], zoom: 9 } : { center: [38.5, -96], zoom: 4 });
  const [hailView, setHailView] = useState<{ lat: number; lng: number; bounds: ViewBounds | undefined }>({ lat: viewRef.current.center[0], lng: viewRef.current.center[1], bounds: undefined });
  const hailCenter = { lat: hailView.lat, lng: hailView.lng };
  const fetchHail = useServerFn(getLiveHail);
  // A historical day must never show the latest rolling radar as that day's hail.
  const mapHail = useQuery({ queryKey: ["map-hail", hailView], queryFn: () => fetchHail({ data: { center: hailCenter, points: [], ...(hailView.bounds ? { bounds: hailView.bounds } : {}) } }), staleTime: 4 * 60_000, refetchInterval: 5 * 60_000, retry: 1, enabled: !hailHistorical });
  const fetchDayHail = useServerFn(getDayHail);
  const dayHail = useQuery({ queryKey: ["map-day-hail", hailDay, hailView], queryFn: () => fetchDayHail({ data: { center: hailCenter, day: hailDay!, ...(hailView.bounds ? { bounds: hailView.bounds } : {}) } }), placeholderData: (previous, query) => query?.queryKey[1] === hailDay ? previous : undefined, staleTime: 30 * 60_000, retry: 1, enabled: hailHistorical });
  // Company-area read used once per selected date to frame its actual stored cells, wherever the map is looking.
  const dayArea = useQuery({ queryKey: ["map-day-hail-area", hailDay, Math.round(viewRef.current.center[0]), Math.round(viewRef.current.center[1])], queryFn: () => fetchDayHail({ data: { center: { lat: viewRef.current.center[0], lng: viewRef.current.center[1] }, day: hailDay! } }), staleTime: 30 * 60_000, retry: 1, enabled: hailHistorical });
  const visibleHail = hailHistorical ? (dayHail.data?.cells ?? []) : (mapHail.data?.cells ?? (mapHail.isLoading ? liveHail : []));
  const hailValidAt = mapHail.data?.validAt ?? mapHail.data?.lastValidAt ?? null;
  const hailStale = mapHail.isError || !!mapHail.data?.stale;
  const hailTruncated = !!mapHail.data?.truncated;
  const hailLoading = hailHistorical ? dayHail.isLoading : mapHail.isLoading;
  const hailUnavailable = hailHistorical ? (dayHail.isError ? "Stored radar history could not be loaded." : dayHail.data && !dayHail.data.available ? dayHail.data.reason : null) : null;
  const hailError = mapHail.isError ? "Radar hail could not be loaded; no hail cells are shown for this view." : mapHail.data?.error ?? null;

  const [catalog, setCatalog] = useState<RadarCatalog | null>(null);
  const catalogRef = useRef<RadarCatalog | null>(null); catalogRef.current = catalog;
  const [radarLoading, setRadarLoading] = useState(true);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [radarTileError, setRadarTileError] = useState<string | null>(null);
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const frames = useMemo(() => catalog?.frames ?? [], [catalog]);
  const frame = frames[Math.min(frameIndex, Math.max(0, frames.length - 1))] ?? frames[frames.length - 1];

  // Create the map once. Data refreshes update their own layers instead of reloading every tile and pin.
  useEffect(() => {
    let disposed = false;
    let resize: ResizeObserver | undefined;
    let resizeFrame = 0;
    let hoverFrame = 0;
    let map: LeafletMap | undefined;
    const onWheel = (e: WheelEvent) => {
      if (!map || (!e.ctrlKey && !e.metaKey)) return;
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const next = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), map.getZoom() - dy * 0.003));
      map.setZoomAround(map.mouseEventToLatLng(e), next, { animate: false });
    };
    void Promise.all([import("leaflet"), import("@/lib/dark-map")]).then(([L, { darkMapLayer }]) => {
      if (disposed || !element.current) return;
      map = L.map(element.current, { center: viewRef.current.center, zoom: viewRef.current.zoom, minZoom: 1, maxZoom: 19, zoomSnap: 0.25, zoomDelta: 0.5, scrollWheelZoom: false });
      mapRef.current = map;
      // Dev-only handle so browser checks can project known coordinates onto the rendered hail canvas.
      if (import.meta.env.DEV) (element.current as HTMLDivElement & { __stormMap?: LeafletMap }).__stormMap = map;
      element.current.addEventListener("wheel", onWheel, { passive: false });
      const data = " · NOAA SPC/NWS/MRMS";
      const bases: Record<BaseName, Layer> = {
        Terrain: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "© Esri World Topo" + data }),
        Light: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "© Esri World Street Map" + data }),
        Street: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxNativeZoom: 18, maxZoom: 19, attribution: "© OpenStreetMap contributors" + data }),
        "Satellite + labels": L.layerGroup([
          L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar" + data }),
          L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19 }),
        ]),
        Dark: darkMapLayer(),
      };
      const hail = L.layerGroup(), warnings = L.layerGroup(), reportLayer = L.layerGroup(), pinLayer = L.layerGroup(), focusLayer = L.layerGroup();
      const hp = map.createPane("hail"); hp.style.opacity = "1"; hp.style.zIndex = "390"; hp.style.pointerEvents = "none";
      // Leaflet stacks markers by screen height, so the clicked pin needs its own pane to be truly on top.
      const sp = map.createPane("selected-pin"); sp.style.zIndex = "640";
      // Hail is requested for exactly the viewed area (snapped outward to 0.25° so small pans reuse the response).
      const updateHailCenter = () => {
        const center = map!.getCenter(), b = map!.getBounds();
        const lat = Math.round(center.lat * 2) / 2, lng = Math.round(center.lng * 2) / 2;
        const q = (v: number, up: boolean) => (up ? Math.ceil(v * 4) : Math.floor(v * 4)) / 4;
        const bounds = { south: q(b.getSouth(), false), west: q(b.getWest(), false), north: q(b.getNorth(), true), east: q(b.getEast(), true) };
        setHailView((p) => p.lat === lat && p.lng === lng && p.bounds && p.bounds.south === bounds.south && p.bounds.west === bounds.west && p.bounds.north === bounds.north && p.bounds.east === bounds.east ? p : { lat, lng, bounds });
      };
      map.on("moveend", updateHailCenter);
      map.on("click", (e) => pickRef.current?.(e.latlng.lat, e.latlng.lng));
      map.on("mouseout", () => setHoverHail(0));
      map.on("mousemove", (e) => {
        if (hoverFrame) return;
        hoverFrame = requestAnimationFrame(() => {
          hoverFrame = 0;
          setHoverHail(hoverLookupRef.current(e.latlng.lat, e.latlng.lng));
        });
      });
      resize = new ResizeObserver(() => {
        if (resizeFrame) return;
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0;
          map?.invalidateSize({ pan: false, animate: false });
        });
      });
      resize.observe(element.current);
      setBundle({ L, map, bases, hail, warnings, reports: reportLayer, pins: pinLayer, focus: focusLayer });
      updateHailCenter();
      readyRef.current?.();
    }).catch(() => setRadarError("The map could not be initialized. Reload to try again."));
    return () => {
      disposed = true;
      if (map) { const c = map.getCenter(); viewRef.current = { center: [c.lat, c.lng], zoom: map.getZoom() }; }
      if (element.current) element.current.removeEventListener("wheel", onWheel);
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      resize?.disconnect(); map?.remove(); mapRef.current = null; hailRendererRef.current = null; radarRef.current = null;
    };
  }, []);

  useEffect(() => {
    const observer = new MutationObserver(() => setThemeVersion((v) => v + 1));
    observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    const timer = window.setInterval(() => setClock(Date.now()), 30_000);
    return () => { observer.disconnect(); window.clearInterval(timer); };
  }, []);

  // Fetch exact past-frame timestamps; nowcast/forecast frames are deliberately not accepted.
  useEffect(() => {
    let disposed = false;
    let controller: AbortController | undefined;
    const load = async () => {
      controller?.abort(); controller = new AbortController();
      try {
        const catalogUrl = `${RAINVIEWER_CATALOG_URL}?_=${Math.floor(Date.now() / 300_000)}`;
        const res = await fetch(catalogUrl, { signal: controller.signal, cache: "no-store", headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`Radar catalog HTTP ${res.status}`);
        const parsed = parseRadarCatalog(await res.json());
        if (disposed) return;
        setCatalog(parsed); setRadarError(null); setRadarLoading(false);
      } catch (error) {
        if (disposed || (error instanceof DOMException && error.name === "AbortError")) return;
        setRadarLoading(false);
        setRadarError(catalogRef.current ? "Radar refresh failed; the last received frames remain available and may be stale." : "Precipitation radar is unavailable right now. This is a provider error, not a no-storm result.");
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 5 * 60_000);
    return () => { disposed = true; controller?.abort(); window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!frames.length) { setFrameIndex(0); return; }
    setFrameIndex(frames.length - 1);
    // Catalog refreshes must not restart animation or override a user's playback choice.
    if (focusRef.current || weatherModeRef.current !== "all" || window.matchMedia("(prefers-reduced-motion: reduce)").matches || frames.length < 2) setPlaying(false);
    else setPlaying((current) => current || RADAR_AUTOPLAY_DEFAULT);
  }, [catalog, frames.length]);

  useEffect(() => {
    if (focus || weatherMode !== "all") setPlaying(false);
  }, [focus?.key, weatherMode]);

  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const timer = window.setTimeout(() => setFrameIndex((i) => (i + 1) % frames.length), frameIndex >= frames.length - 1 ? 1800 : 850);
    return () => window.clearTimeout(timer);
  }, [playing, frameIndex, frames.length]);

  useEffect(() => {
    if (!bundle) return;
    for (const layer of Object.values(bundle.bases)) layer.remove();
    bundle.bases[baseName].addTo(bundle.map);
  }, [bundle, baseName]);

  // One active precipitation tile layer, never eleven competing layers.
  useEffect(() => {
    if (!bundle || !catalog || !frame) return;
    if (!radarRef.current) {
      let tileFailed = false;
      radarRef.current = bundle.L.tileLayer(radarTileUrl(catalog.host, frame), {
        opacity: RADAR_OPACITY, zIndex: 320, maxNativeZoom: RADAR_MAX_NATIVE_ZOOM, maxZoom: 19, className: "radar-vivid",
        attribution: 'Radar © <a href="https://www.rainviewer.com/" target="_blank" rel="noopener noreferrer">RainViewer</a>',
      });
      radarRef.current.on("loading", () => { tileFailed = false; });
      radarRef.current.on("tileerror", () => { tileFailed = true; setRadarTileError("Some precipitation radar tiles did not load; blank tiles are not a no-storm result."); });
      radarRef.current.on("load", () => { if (!tileFailed) setRadarTileError(null); });
    } else radarRef.current.setUrl(radarTileUrl(catalog.host, frame));
  }, [bundle, catalog, frame?.path]);

  useEffect(() => {
    const layer = radarRef.current;
    if (!bundle || !layer) return;
    layer.setOpacity(RADAR_OPACITY);
    if (layerVisibility.precipitation && frame) layer.addTo(bundle.map); else layer.remove();
  }, [bundle, layerVisibility.precipitation, frame?.path]);

  useEffect(() => {
    if (!bundle) return;
    const { L, map, hail } = bundle;
    hail.clearLayers();
    // One canvas renderer for the life of the map; a new one per redraw left stale canvases stacked in the pane.
    const renderer = hailRendererRef.current ??= L.canvas({ pane: "hail", padding: 0.25 });
    const css = getComputedStyle(map.getContainer());
    // Filled exact 0.01° MRMS squares (same-band row merges only), translucent so streets stay readable,
    // plus the exact outer/inner edge of their union so the swath reads clearly on any basemap.
    for (const run of cellRuns(visibleHail)) L.rectangle(run.bounds, { renderer, stroke: false, fillColor: css.getPropertyValue(`--hail-${run.band}`).trim(), fillOpacity: 0.62, interactive: false, pane: "hail" }).addTo(hail);
    const edges = footprintEdges(visibleHail);
    if (edges.length) L.polyline(edges, { renderer, color: css.getPropertyValue("--hail-6").trim(), weight: 1.6, opacity: 0.95, interactive: false, pane: "hail" }).addTo(hail);
    hoverLookupRef.current = layerVisibility.hailEstimates ? cellLookup(visibleHail) : () => 0;
    if (layerVisibility.hailEstimates) hail.addTo(map); else hail.remove();
    setHoverHail(0);
  }, [bundle, visibleHail, layerVisibility.hailEstimates, themeVersion]);

  // Selecting a past date or a radar hail detection always turns the hail footprint back on.
  useEffect(() => { if (hailHistorical || focus?.source === "radar" || focus?.source === "mixed") setShowHail(true); }, [hailDay, focus?.key]);

  // Fit a newly selected past date to its actual stored cells (unless a selected storm already framed the map).
  const fittedDayRef = useRef<string | null>(null);
  useEffect(() => {
    if (!bundle || !hailHistorical || fittedDayRef.current === hailDay || !dayArea.data?.available) return;
    fittedDayRef.current = hailDay!;
    const extent = mainSwathExtent(dayArea.data.cells);
    if (!extent || focusRef.current?.bounds?.length) return;
    bundle.map.fitBounds(extent, { padding: [36, 36], maxZoom: 11, animate: false });
  }, [bundle, hailDay, dayArea.data]);

  useEffect(() => {
    if (!bundle) return;
    const { L, map, warnings } = bundle;
    warnings.clearLayers();
    const css = getComputedStyle(map.getContainer());
    const token = (name: string) => css.getPropertyValue(name).trim();
    for (const a of visibleAlerts) {
      if (alertIsExpired(a, clock)) continue;
      const c = a.event.includes("Tornado") ? token("--destructive") : a.event.includes("Flood") ? token("--success") : token("--primary");
      a.polygons.forEach((outer, i) => {
        if (outer.length < 3) return;
        const holes = a.polygonHoles?.[i] ?? [];
        const tip = document.createElement("div");
        const title = document.createElement("strong"); title.textContent = a.event;
        const time = document.createElement("div"); time.textContent = `NWS warning/watch · expires ${formatLocalDateTime(a.expires)}`;
        tip.append(title, time);
        L.polygon([outer, ...holes], { color: c, weight: 3, fillOpacity: 0.16, dashArray: a.event.includes("Watch") ? "7 6" : undefined }).bindTooltip(tip).addTo(warnings);
      });
    }
    if (layerVisibility.warnings) warnings.addTo(map); else warnings.remove();
  }, [bundle, visibleAlerts, layerVisibility.warnings, clock, themeVersion]);

  useEffect(() => {
    if (!bundle) return;
    const { L, map, reports: group } = bundle;
    group.clearLayers();
    const css = getComputedStyle(map.getContainer());
    const token = (name: string) => css.getPropertyValue(name).trim();
    const color = { hail: token("--warning"), wind: token("--primary"), tornado: token("--destructive") };
    for (const r of visibleReports) {
      if (!validLatLng(r.lat, r.lng)) continue;
      const tip = document.createElement("div");
      const size = document.createElement("strong"); size.textContent = formatMagnitude(r);
      const place = document.createElement("div"); place.textContent = `${r.location}, ${r.county} Co., ${r.state}`;
      const observed = document.createElement("div"); observed.textContent = `Observed ${formatReportDateTime(r)}`;
      const source = document.createElement("div"); source.textContent = r.location === "Simulated storm" ? "SIMULATED TEST · not a real storm" : r.time.startsWith("Radar") ? "MRMS estimate at a watched address · not a ground report" : "Preliminary ground report · NOAA SPC";
      tip.append(size, place, observed, source);
      if (r.observedAt) { const local = document.createElement("div"); local.textContent = `Local: ${formatLocalDateTime(r.observedAt)}`; tip.appendChild(local); }
      L.circleMarker([r.lat, r.lng], { radius: 7, color: token("--card"), fillColor: color[r.kind], fillOpacity: 1, weight: 2 }).bindTooltip(tip).addTo(group);
    }
    if (layerVisibility.reports) group.addTo(map); else group.remove();
  }, [bundle, visibleReports, layerVisibility.reports, themeVersion]);

  useEffect(() => {
    if (!bundle) return;
    const { L, map, pins: group } = bundle;
    group.clearLayers();
    // Leaflet orders markers by screen height, so a clicked lead moves into its own pane to sit above every other pin.
    let raised: { marker: Marker; base: number } | null = null;
    const moveToPane = (m: Marker, pane: string, base: number) => {
      group.removeLayer(m);
      m.setZIndexOffset(base);
      m.options.pane = pane;
      group.addLayer(m);
    };
    const raise = (m: Marker, base: number, id: string) => {
      if (raised && raised.marker !== m) moveToPane(raised.marker, "markerPane", raised.base);
      raised = { marker: m, base };
      raisedIdRef.current = id;
      moveToPane(m, "selected-pin", base);
    };
    for (const c of pins) {
      if (!validLatLng(c.lat, c.lng)) continue;
      const hit = c.hit;
      const pin = document.createElement("span");
      pin.className = `map-pin ${hit ? "map-pin-hit" : c.markerClass}`;
      pin.textContent = hit ? formatMagnitude(hit.report).replace(" hail", "") : (c.icon ?? "⌂");
      if (c.repColor) pin.style.boxShadow = `0 0 0 2px var(--card), 0 0 0 4px ${c.repColor}`;
      const content = document.createElement("span"); content.appendChild(pin);
      if (c.repColor && c.repInitials) { const chip = document.createElement("span"); chip.className = "map-pin-rep"; chip.style.background = c.repColor; chip.textContent = c.repInitials; content.appendChild(chip); }
      const icon = L.divIcon({ className: "client-map-marker", html: content, iconSize: [hit ? 44 : 28, 38], iconAnchor: [hit ? 22 : 14, 35] });
      const tip = document.createElement("div");
      const n = document.createElement("strong"); n.textContent = c.name;
      const ad = document.createElement("div"); ad.textContent = c.address;
      const status = document.createElement("div");
      status.textContent = hit ? `${hit.report.location === "Simulated storm" ? "SIMULATED TEST · not a real storm · " : "Hail report near · "}${formatMagnitude(hit.report)} · ${hit.miles.toFixed(1)} mi away · ${formatReportDateTime(hit.report)}` : (c.statusText ?? "Monitored · no nearby report in this window");
      status.style.fontWeight = hit ? "700" : "400";
      const marker = document.createElement("div"); marker.textContent = `Marker: ${c.marker}`;
      tip.append(n, ad, ...(c.rep ? [`Picked by: ${c.rep}`] : []), marker, status);
      const base = hit ? 1000 : 0;
      const isRaised = c.id === raisedIdRef.current;
      const leadMarker = L.marker([c.lat, c.lng], { icon, title: c.name, zIndexOffset: base, pane: isRaised ? "selected-pin" : "markerPane", riseOnHover: true }).bindTooltip(tip);
      if (isRaised) raised = { marker: leadMarker, base };
      leadMarker.on("click", () => { raise(leadMarker, base, c.id); selectRef.current?.(c); }).addTo(group);
    }
    if (home && validLatLng(home.lat, home.lng)) {
      const marker = document.createElement("span"); marker.className = "map-pin map-pin-home"; marker.textContent = "★";
      const icon = L.divIcon({ className: "client-map-marker", html: marker, iconSize: [28, 38], iconAnchor: [14, 35] });
      L.marker([home.lat, home.lng], { icon, title: "Your company", zIndexOffset: 2000 }).bindTooltip(`Your company · ${home.address}`).addTo(group);
    }
    if (showPins) group.addTo(map); else group.remove();
    if (!fittedRef.current && !focusRef.current && pins.length) {
      const valid = pins.filter((p) => validLatLng(p.lat, p.lng));
      if (valid.length) {
        fittedRef.current = true;
        const bounds = L.latLngBounds(valid.map((p) => [p.lat, p.lng] as [number,number]));
        if (valid.length === 1) map.setView(bounds.getCenter(), 13, { animate: false }); else map.fitBounds(bounds, { padding: [40,40], maxZoom: 14, animate: false });
      }
    }
  }, [bundle, pins, home?.lat, home?.lng, home?.address, showPins]);

  useEffect(() => {
    if (!home || fittedRef.current || !bundle || focusRef.current) return;
    viewRef.current = { center: [home.lat, home.lng], zoom: 9 };
    fittedRef.current = true;
    bundle.map.setView([home.lat, home.lng], 9, { animate: false });
  }, [bundle, home?.lat, home?.lng]);

  useEffect(() => {
    if (!focus || !bundle || !validLatLng(focus.lat, focus.lng)) return;
    fittedRef.current = true;
    viewRef.current = { center: [focus.lat, focus.lng], zoom: focus.zoom };
    const bounds = focus.bounds?.filter((p) => validLatLng(p[0], p[1]));
    bundle.map.stop();
    bundle.map.invalidateSize({ pan: false, animate: false });
    if (bounds?.length) { fittedFocusRef.current = focus; bundle.map.fitBounds(bounds, { padding: [40,40], maxZoom: 12, animate: false }); }
    else bundle.map.setView([focus.lat, focus.lng], focus.zoom, { animate: false });
  }, [bundle, focus]);

  useEffect(() => {
    if (!bundle) return;
    const { L, map, focus: layer } = bundle;
    layer.clearLayers();
    if (!focus || !validLatLng(focus.lat, focus.lng)) { layer.remove(); return; }
    const css = getComputedStyle(map.getContainer());
    const bounds = focus.bounds?.filter((point) => validLatLng(point[0], point[1]));
    if (bounds?.length && (focus.source === "radar" || focus.source === "mixed")) {
      const outline = L.rectangle(bounds, { color: css.getPropertyValue("--primary").trim(), weight: 3, fill: false, dashArray: "8 6", interactive: false });
      outline.bindTooltip(focus.source === "mixed" ? "Overview camera bounds · report points and bounding boxes are not damage footprints" : "Selected radar detection bounds · not a storm track or damage footprint");
      outline.addTo(layer);
    } else if (!bounds?.length) L.circleMarker([focus.lat, focus.lng], { radius: 13, color: css.getPropertyValue("--card").trim(), weight: 3, fillColor: css.getPropertyValue("--primary").trim(), fillOpacity: 0.22, interactive: false }).addTo(layer);
    layer.addTo(map);
  }, [bundle, focus, themeVersion]);

  const statusMessages = [...(layerVisibility.precipitation ? [radarError, radarTileError] : []), ...(layerVisibility.hailEstimates ? [hailError] : [])].filter(Boolean) as string[];
  const latestFrame = frames[frames.length - 1];
  const viewingLatest = !!frame && frame.time === latestFrame?.time;
  const stale = viewingLatest && radarIsStale(latestFrame, clock);
  const historical = !!frame && !viewingLatest;

  return <div className="sb-weather-map relative w-full overflow-hidden rounded-lg border border-border bg-muted" style={{ height }} data-selected-event={focus?.eventId ?? ""} data-selected-source={focus?.source ?? ""} data-weather-mode={weatherMode} data-precipitation-layer={layerVisibility.precipitation ? "visible" : "hidden"} data-hail-layer={layerVisibility.hailEstimates ? "visible" : "hidden"} data-report-layer={layerVisibility.reports ? weatherMode : "hidden"} data-warning-layer={layerVisibility.warnings ? "visible" : "hidden"} data-crm-layer={showPins ? "visible" : "hidden"}>
    <div ref={element} className="absolute inset-0" aria-label="Weather map with precipitation radar, NOAA hail estimates, observed reports and NWS warnings" />

    <div className="absolute left-14 top-3 z-[600] flex max-w-[calc(100%-8rem)] items-start gap-2">
      <button type="button" className={`sb-map-control flex h-9 items-center gap-1.5 px-2.5 text-xs font-semibold ${layerVisibility.hailEstimates && visibleHail.length ? "sb-hail-flash" : ""}`} onClick={() => { setKeyOpen((v) => !v); setLayersOpen(false); }} aria-expanded={keyOpen} aria-label="Weather map key and source freshness">
        <CloudHail className="h-4 w-4" /><span className="hidden min-[420px]:inline">Weather key</span><span className="min-[420px]:hidden">Key</span>
      </button>
      {layerVisibility.hailEstimates && hoverHail > 0 && <span className="sb-map-control flex h-9 items-center gap-1.5 whitespace-nowrap px-2.5 text-xs font-semibold"><span className="h-3 w-3 rounded-sm" style={{ background: `var(--hail-${hailBand(hoverHail)})` }} />~{hoverHail.toFixed(2)}″ MRMS estimate</span>}
    </div>

    {keyOpen && <section className="sb-map-panel absolute left-14 top-14 z-[610] w-[min(25rem,calc(100%-4.5rem))] p-3 text-xs" aria-label="Weather source key">
      <div className="flex items-center justify-between gap-2"><strong>What this map shows</strong><button type="button" aria-label="Close weather key" onClick={() => setKeyOpen(false)}><X className="h-4 w-4" /></button></div>
      <div className="mt-3 space-y-3">
        {weatherMode === "all" && <div><div className="flex items-center justify-between gap-2 font-semibold"><span>Precipitation radar</span><span>RainViewer</span></div><div className="sb-radar-ramp mt-1 h-2.5 rounded-sm" /><p className="mt-1 text-muted-foreground">Past intensity frames only. Provider colours show precipitation, not hail size, a storm track or roof damage. Native radar tiles use zoom 7 and are safely enlarged at closer views.</p></div>}
        {weatherMode !== "wind" && <div><div className="flex items-center justify-between gap-2 font-semibold"><span>24-hour maximum hail estimate</span><span>NOAA MRMS</span></div><div className="mt-1 grid grid-cols-7 gap-1">{HAIL_SCALE.map((s, i) => <div key={s.label} className="text-center"><div className="h-2.5 rounded-sm" style={{ background: `var(--hail-${i + 1})` }} /><div className="mt-0.5 text-[9px]">{s.label}</div></div>)}</div><p className="mt-1 text-muted-foreground">Raw 0.01° (~1 km) MESH cells, to 0.05″. No gap filling, inferred tracks or report-based polygons. Estimates are not observed hail paths or verified damage.</p></div>}
        <p><strong>Points:</strong> preliminary NOAA SPC ground reports with source time. Fixed-size dots are not affected areas.</p>
        {weatherMode === "all" && <p><strong>Outlined areas:</strong> current NWS warnings/watches; expired alerts are removed.</p>}
        {weatherMode !== "wind" && hailHistorical && <div className="rounded-md border border-border bg-muted/60 p-2"><strong>{archiveDayLabel(hailDay!)}</strong><p className="mt-1 text-muted-foreground">{dayHail.isLoading ? "Loading stored hail estimates for this day…" : dayHail.isError ? "Radar history unavailable; no hail cells are shown." : dayHail.data && !dayHail.data.available ? `${dayHail.data.reason} No hail cells are shown; this is not a no-hail result.` : visibleHail.length ? `${visibleHail.length.toLocaleString()} stored cells ≥0.50" near this view${dayHail.data?.truncated ? " · capped; zoom in" : ""}. Latest live radar is hidden while a past date is selected.` : "No stored MRMS cells ≥0.50\" near this view for this day. Radar estimates are not ground reports."}</p></div>}
        {weatherMode !== "wind" && !hailHistorical && <div className="rounded-md border border-border bg-muted/60 p-2"><strong>{hailValidAt ? radarPeriodLabel(hailValidAt, hailStale) : mapHail.isLoading ? "Loading NOAA MRMS hail estimates…" : hailError ? "Radar hail footprint unavailable" : "No stored MRMS hail cells in this view"}</strong><p className="mt-1 text-muted-foreground">{visibleHail.length ? `${visibleHail.length.toLocaleString()} cells in this response` : mapHail.isLoading ? "Loading viewed-area hail cells…" : hailError ? "No hail cells shown because the source is unavailable or stale." : "No stored MRMS hail cells in this view; this is not an all-clear forecast."}{hailTruncated ? " · Response capped; zoom in for the complete viewed area." : ""}</p></div>}
      </div>
    </section>}

    <div className="absolute right-3 top-3 z-[600]">
      <button type="button" className="sb-map-control flex h-9 items-center gap-1.5 px-2.5 text-xs font-semibold" onClick={() => { setLayersOpen((v) => !v); setKeyOpen(false); }} aria-expanded={layersOpen} aria-label="Map layers"><Layers3 className="h-4 w-4" /><span className="hidden min-[420px]:inline">Layers</span></button>
      {layersOpen && <section className="sb-map-panel mt-2 w-56 p-3 text-xs" aria-label="Weather map layers">
        <div className="flex items-center justify-between gap-2"><strong>Map layers</strong><button type="button" aria-label="Close map layers" onClick={() => setLayersOpen(false)}><X className="h-4 w-4" /></button></div>
        <label className="mt-3 block font-semibold">Basemap<select className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2" value={baseName} onChange={(e) => setBaseName(e.target.value as BaseName)}>{BASE_NAMES.map((name) => <option key={name}>{name}</option>)}</select></label>
        {onWeatherModeChange && <div className="mt-3 rounded-md border border-border bg-muted/50 p-2"><span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Weather focus</span><div className="mt-1.5 grid grid-cols-2 gap-1.5"><button type="button" aria-pressed={weatherMode === "hail"} className={`rounded-md border border-border px-2 py-1.5 font-semibold ${weatherMode === "hail" ? "bg-primary text-primary-foreground" : "bg-card"}`} onClick={() => onWeatherModeChange("hail")}>Hail only</button><button type="button" aria-pressed={weatherMode === "wind"} className={`rounded-md border border-border px-2 py-1.5 font-semibold ${weatherMode === "wind" ? "bg-primary text-primary-foreground" : "bg-card"}`} onClick={() => onWeatherModeChange("wind")}>Wind only</button></div></div>}
        <div className="mt-3 space-y-2">{([
          [layerVisibility.precipitation, setShowPrecip, "Precipitation radar", !frame],
          [layerVisibility.hailEstimates, setShowHail, "NOAA hail estimates", false],
          [layerVisibility.reports, setShowReports, "SPC report points", false],
          [layerVisibility.warnings, setShowWarnings, "NWS warning areas", false],
          [showPins, setShowPins, "CRM pins", false],
        ] as const).map(([checked, setter, label, disabled]) => <label key={label} className={`flex items-center gap-2 ${disabled || (weatherMode !== "all" && label !== "CRM pins") ? "opacity-50" : ""}`}><input type="checkbox" className="h-4 w-4 accent-primary" checked={checked} disabled={disabled || (weatherMode !== "all" && label !== "CRM pins")} onChange={(e) => setter(e.target.checked)} />{label}</label>)}</div>
        {weatherMode !== "all" && <p className="mt-2 text-[10px] text-muted-foreground">Only {weatherMode} weather is visible. CRM pins stay independent. Show All Weather restores your previous checkboxes.</p>}
        <p className="mt-3 border-t border-border pt-2 text-muted-foreground">Ctrl/Cmd + scroll to zoom. On touch screens, drag and pinch the map.</p>
      </section>}
    </div>

    {layerVisibility.hailEstimates && <section aria-label="Hail size legend" data-hail-cells={visibleHail.length} className="sb-map-panel absolute right-3 top-14 z-[595] w-[min(15rem,calc(100%-4.5rem))] px-2.5 py-2 text-[10px]">
      <div className="flex items-center justify-between gap-2 font-bold"><span className="truncate">{hailHistorical ? `Hail · ${hailDay}` : "Hail · last 24 h"}</span><span className="shrink-0 font-semibold text-muted-foreground">MRMS est.</span></div>
      <div className="mt-1 grid grid-cols-7 gap-0.5">{HAIL_SCALE.map((s, i) => <div key={s.label} className="text-center"><div className="h-2.5 rounded-[2px] border border-border" style={{ background: `var(--hail-${i + 1})` }} /><div className="mt-0.5 leading-none">{s.label}</div></div>)}</div>
      <p className="mt-1 leading-snug text-muted-foreground">{hailLoading ? "Loading hail footprint…" : hailUnavailable ? `${hailUnavailable} Not a no-hail result.` : visibleHail.length ? `${visibleHail.length.toLocaleString()} radar cells in view${(hailHistorical ? dayHail.data?.truncated : hailTruncated) ? " · largest shown, zoom in for all" : ""}` : hailHistorical ? "No stored cells ≥0.50″ in this view." : "No radar hail cells in this view."}</p>
    </section>}

    {statusMessages.length > 0 && <div role="status" className="sb-map-control absolute left-1/2 top-14 z-[590] w-max max-w-[calc(100%-1rem)] -translate-x-1/2 px-3 py-2 text-center text-[11px] text-warning-ink">{statusMessages.join(" ")}</div>}

    {focus?.title && <section aria-live="polite" className={`sb-map-panel absolute ${weatherMode === "all" ? "bottom-32" : "bottom-16"} left-3 z-[600] w-[min(28rem,calc(100%-1.5rem))] p-3 text-xs`}>
      <div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Selected storm</div><strong className="mt-0.5 block text-sm">{focus.title}</strong></div>{onClearFocus && <button type="button" aria-label="Clear selected storm" className="shrink-0 rounded p-1 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={onClearFocus}><X className="h-4 w-4" /></button>}</div>
      {focus.detail && <p className="mt-1.5 text-muted-foreground">{focus.detail}</p>}
      {focusEvidence && <p className="mt-1.5 text-muted-foreground">{focusEvidence}</p>}
    </section>}

    {weatherMode !== "all" && onWeatherModeChange && <button type="button" aria-label="Show All Weather" className="sb-map-control absolute bottom-3 left-3 z-[620] flex h-9 items-center px-3 text-xs font-semibold" onClick={() => onWeatherModeChange("all")}>Show All Weather</button>}

    {weatherMode === "all" && <div className="sb-radar-timeline absolute bottom-3 left-1/2 z-[600] w-[min(40rem,calc(100%-1rem))] -translate-x-1/2 rounded-xl border border-border bg-card/95 px-2.5 py-2 text-card-foreground shadow-lift backdrop-blur-sm">
      <div className="flex items-center gap-1.5">
        <button type="button" className="sb-timeline-button" aria-label="Previous radar frame" disabled={!frames.length} onClick={() => { setPlaying(false); setFrameIndex((i) => Math.max(0, i - 1)); }}><SkipBack className="h-4 w-4" /></button>
        <button type="button" className="sb-timeline-button sb-timeline-play" aria-label={playing ? "Pause radar playback" : "Play past radar frames"} disabled={frames.length < 2} onClick={() => setPlaying((v) => !v)}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
        <button type="button" className="sb-timeline-button" aria-label="Next radar frame" disabled={!frames.length} onClick={() => { setPlaying(false); setFrameIndex((i) => Math.min(frames.length - 1, i + 1)); }}><SkipForward className="h-4 w-4" /></button>
        <div className="min-w-0 flex-1 pl-1 leading-tight">
          <div className="flex items-center gap-2"><span className="truncate text-xs font-bold">{frame ? radarLocalLabel(frame) : radarLoading ? "Loading radar frames…" : "Radar unavailable"}</span>{frame && stale && <span className="shrink-0 rounded bg-warning/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-warning-ink">Stale</span>}{historical && <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-muted-foreground">History</span>}</div>
          <span className="block truncate text-[10px] text-muted-foreground">{frame ? `${radarUtcLabel(frame)} · past precipitation radar · RainViewer` : "Provider status is not a no-storm result"}</span>
        </div>
        {frame && <button type="button" className="hidden rounded-md border border-border px-2 py-1 text-[10px] font-semibold min-[420px]:block" onClick={() => { setPlaying(false); setFrameIndex(frames.length - 1); }}>Latest</button>}
      </div>
      <input className="sb-radar-slider mt-1.5 w-full" type="range" min={0} max={Math.max(0, frames.length - 1)} step={1} value={Math.min(frameIndex, Math.max(0, frames.length - 1))} disabled={!frames.length} aria-label="Radar playback time" aria-valuetext={frame ? `${radarLocalLabel(frame)}, ${radarUtcLabel(frame)}` : "No radar frame"} onChange={(e) => { setPlaying(false); setFrameIndex(Number(e.target.value)); }} />
      <div className="flex justify-between text-[9px] text-muted-foreground"><span>{frames[0] ? radarLocalLabel(frames[0]) : "—"}</span><span>{frames[frames.length - 1] ? `Latest ${radarLocalLabel(frames[frames.length - 1]!)}` : "—"}</span></div>
    </div>}
  </div>;
}
