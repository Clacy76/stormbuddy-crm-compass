import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { ClientProperty } from "@/lib/crm-demo";
import { formatMagnitude, formatReportTime, type StormReport, type WeatherAlert } from "@/lib/noaa";

export interface StormMapFocus { lat: number; lng: number; zoom: number; key: number }

// Real NOAA reports and NWS alerts on OpenStreetMap; Leaflet loads only after hydration.
export function StormMap({ reports, alerts, clients, hitIds, focus }: { reports: StormReport[]; alerts: WeatherAlert[]; clients: ClientProperty[]; hitIds: Set<string>; focus: StormMapFocus | null }) {
  const element = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const viewRef = useRef<{ center: [number, number]; zoom: number }>({ center: [38.5, -96], zoom: 4 });

  useEffect(() => {
    let disposed = false;
    let teardown: (() => void) | undefined;
    const build = () => import("leaflet").then((L) => {
      if (disposed || !element.current) return;
      const map = L.map(element.current, { center: viewRef.current.center, zoom: viewRef.current.zoom, scrollWheelZoom: true, preferCanvas: true });
      mapRef.current = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap contributors · Data: NOAA SPC & NWS" }).addTo(map);
      const css = getComputedStyle(element.current);
      const t = (n: string) => css.getPropertyValue(n).trim();
      const color = { hail: t("--warning"), wind: t("--primary"), tornado: t("--destructive"), success: t("--success") };
      for (const a of alerts) {
        const c = a.event.includes("Tornado") ? color.tornado : a.event.includes("Flood") ? color.success : color.wind;
        for (const poly of a.polygons) if (poly.length > 2) L.polygon(poly, { color: c, weight: 2, fillOpacity: .12, dashArray: a.event.includes("Watch") ? "6 6" : undefined }).bindTooltip(a.event).addTo(map);
      }
      for (const r of reports) {
        const radius = r.kind === "hail" ? Math.min(14, 4 + (Number(r.magnitude) || 100) / 40) : 6;
        const tip = document.createElement("div");
        const s = document.createElement("strong"); s.textContent = formatMagnitude(r);
        const p = document.createElement("div"); p.textContent = `${r.location}, ${r.county} Co., ${r.state} · ${formatReportTime(r.time)}`;
        tip.append(s, p);
        L.circleMarker([r.lat, r.lng], { radius, color: color[r.kind], fillColor: color[r.kind], fillOpacity: .6, weight: 1 }).bindTooltip(tip).addTo(map);
      }
      for (const c of clients) {
        const hit = hitIds.has(c.id);
        const icon = L.divIcon({ className: "client-map-marker", html: `<span class="map-pin ${hit ? "map-pin-affected" : ""}">⌂</span>`, iconSize: [32, 38], iconAnchor: [16, 35] });
        L.marker([c.lat, c.lng], { icon, title: `${c.name} (sample client)` }).bindTooltip(`${c.name} · sample client${hit ? " · near real hail" : ""}`).addTo(map);
      }
      const resize = new ResizeObserver(() => map.invalidateSize()); resize.observe(element.current);
      teardown = () => { const ctr = map.getCenter(); viewRef.current = { center: [ctr.lat, ctr.lng], zoom: map.getZoom() }; resize.disconnect(); map.remove(); mapRef.current = null; };
    });
    void build();
    const observer = new MutationObserver(() => { teardown?.(); teardown = undefined; void build(); });
    observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    return () => { disposed = true; teardown?.(); observer.disconnect(); };
  }, [reports, alerts, clients, hitIds]);

  useEffect(() => {
    if (!focus) return;
    viewRef.current = { center: [focus.lat, focus.lng], zoom: focus.zoom };
    mapRef.current?.setView([focus.lat, focus.lng], focus.zoom);
  }, [focus]);

  return <div ref={element} className="h-[520px] w-full overflow-hidden rounded-lg border border-border" aria-label="NOAA storm reports map" />;
}
