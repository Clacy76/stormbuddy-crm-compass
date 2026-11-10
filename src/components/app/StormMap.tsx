import { useEffect, useRef } from "react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getLiveHail } from "@/lib/hail.functions";
import { HAIL_SCALE, hailBand } from "@/lib/hail-colors";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { HailCell } from "@/lib/mrms";
import { formatMagnitude, formatReportDateTime, type StormReport, type WeatherAlert } from "@/lib/noaa";

export interface MapPin { id: string; name: string; address: string; lat: number; lng: number; marker: string; markerClass: string; hit?: { report: StormReport; miles: number } | undefined; /** Glyph for a pin that isn't a lead, e.g. a checked address. */ icon?: string | undefined; /** Replaces the "Monitored · no hail nearby" tooltip line. */ statusText?: string | undefined; /** Sales rep who picked this home, plus their color and initials chip. */ rep?: string | undefined; repColor?: string | undefined; repInitials?: string | undefined }
export interface StormMapFocus { lat: number; lng: number; zoom: number; key: number; bounds?: [number,number][] }

// Real NOAA reports and NWS alerts on OpenStreetMap; Leaflet loads only after hydration.
export function StormMap({ reports, alerts, pins, focus, home, height = 520, onPick, onSelectPin, liveHail = [] }: { onPick?: (lat: number, lng: number) => void; onSelectPin?: (pin: MapPin) => void; liveHail?: HailCell[]; reports: StormReport[]; alerts: WeatherAlert[]; pins: MapPin[]; focus: StormMapFocus | null; home?: { lat: number; lng: number; address: string }; height?: number | string }) {
  const element = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const baseRef = useRef("Light");
  const fittedRef = useRef(false);
  const focusRef=useRef(focus);focusRef.current=focus;const fittedFocusRef=useRef<unknown>(null);
  const pickRef = useRef(onPick); pickRef.current = onPick;
  const selectRef = useRef(onSelectPin); selectRef.current = onSelectPin;
  const viewRef = useRef<{ center: [number, number]; zoom: number }>(home ? { center: [home.lat, home.lng], zoom: 9 } : { center: [38.5, -96], zoom: 4 });
  // Fetch radar around the actual viewed location, not only the saved company HQ.
  const [hailCenter, setHailCenter] = useState({ lat: viewRef.current.center[0], lng: viewRef.current.center[1] });
  const fetchHail = useServerFn(getLiveHail);
  const mapHail = useQuery({ queryKey: ["map-hail", hailCenter.lat, hailCenter.lng], queryFn: () => fetchHail({ data: { center: hailCenter, points: [] } }), staleTime: 4 * 60_000, refetchInterval: 5 * 60_000 });
  const visibleHail = mapHail.data?.error ? liveHail : mapHail.data?.cells ?? liveHail;

  useEffect(() => {
    let disposed = false;
    let teardown: (() => void) | undefined;
    const build = () => Promise.all([import("leaflet"),import('@/lib/dark-map')]).then(([L,{darkMapLayer}]) => {
      if (disposed || !element.current) return;
      const map = L.map(element.current, { center: viewRef.current.center, zoom: viewRef.current.zoom, minZoom:1,scrollWheelZoom: false });
      // Radar data is ~1km; soften more as we zoom past its native detail so blocks never show.
      const setBlur = () => { const z = map.getZoom(); map.getContainer().style.setProperty("--radar-blur", `${Math.min(28, Math.max(2, 2 * 2 ** (z - 9)))}px`); };
      setBlur(); map.on("zoomend", setBlur);
      // Plain wheel scrolls the page; zoom only when Ctrl (or pinch, which arrives as ctrl+wheel) is held.
      const onWheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); if (e.deltaY < 0) map.zoomIn(); else map.zoomOut(); };
      element.current.addEventListener("wheel", onWheel, { passive: false });
      mapRef.current = map;
      const activeFocus=focusRef.current;
      if(activeFocus?.bounds?.length&&fittedFocusRef.current!==activeFocus){fittedFocusRef.current=activeFocus;map.fitBounds(activeFocus.bounds,{padding:[40,40],maxZoom:12,animate:false});}
      const updateHailCenter = () => {
        const center = map.getCenter();
        const lat = Math.round(center.lat * 2) / 2, lng = Math.round(center.lng * 2) / 2;
        setHailCenter((previous) => previous.lat === lat && previous.lng === lng ? previous : { lat, lng });
      };
      map.on("moveend", updateHailCenter);
      const data = " · Data: NOAA SPC & NWS";
      // Clean light basemap (pale land, county borders, road shields) to match a hail-map look.
      const light = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "© Esri World Topo" + data });
      const street = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap contributors" + data });
      const satellite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar" + data });
      const hybridLabels = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19 });
      const hybrid = L.layerGroup([L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri" + data }), hybridLabels]);
      const terrain = L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 17, attribution: "© OpenTopoMap, OpenStreetMap" + data });
      const dark = darkMapLayer();
      const radar = L.tileLayer("https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png", { opacity: 0.45, maxNativeZoom: 10, className: "radar-smooth", attribution: "Radar: NEXRAD via Iowa Mesonet" });
      const storm = L.layerGroup([darkMapLayer(), L.tileLayer("https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png", { opacity: 0.7, maxNativeZoom: 10, className: "radar-smooth", attribution: "Radar: NEXRAD" })]);
      const bases: Record<string, L.Layer> = { "Light": light, "Street": street, "Satellite": satellite, "Satellite + labels": hybrid, "Terrain": terrain, "Dark": dark, "Storm radar": storm };
      (bases[baseRef.current] ?? street).addTo(map);
      // Precipitation must be visible without first finding the layer menu.
      if (baseRef.current !== "Storm radar") radar.addTo(map);
      map.on("baselayerchange", (e) => { baseRef.current = e.name; });
      L.control.layers(bases, { "Live radar overlay": radar }, { position: "bottomleft", collapsed: true }).addTo(map);
      const css = getComputedStyle(element.current);
      const t = (n: string) => css.getPropertyValue(n).trim();
      const color = { hail: t("--warning"), wind: t("--primary"), tornado: t("--destructive"), success: t("--success") };
      for (const a of alerts) {
        const c = a.event.includes("Tornado") ? color.tornado : a.event.includes("Flood") ? color.success : color.wind;
        for (const poly of a.polygons) if (poly.length > 2) L.polygon(poly, { color: c, weight: 2, fillOpacity: .12, dashArray: a.event.includes("Watch") ? "6 6" : undefined }).bindTooltip(a.event).addTo(map);
      }
      // Hail swath layer: radar cells (NOAA MRMS, last 24h) plus spotter hail reports painted as
      // nested size bands along the storm track — pale wide envelope outside, darker cores inside.
      const hailColor = (n: number) => t(`--hail-${hailBand(n)}`);
      // Hail colors share one see-through pane: shapes are solid inside it so overlaps don't
      // stack into an opaque blob, and the whole pane is faded so streets and roofs show through.
      if (!map.getPane("hail")) { const hp = map.createPane("hail"); hp.style.opacity = "0.35"; hp.style.zIndex = "390"; hp.style.pointerEvents = "none"; }
      const hailLayer = L.layerGroup();
      const blobs: { lat: number; lng: number; inches: number; r: number }[] = visibleHail.map((c) => ({ lat: c.lat, lng: c.lng, inches: c.inches, r: 0.14 }));
      for (const r of reports) if (r.kind === "hail") { const inch = (Number(r.magnitude) || 100) / 100; blobs.push({ lat: r.lat, lng: r.lng, inches: inch, r: 0.07 + inch * 0.05 }); }
      let sizeAt: (lat: number, lng: number) => number = () => 0;
      if (blobs.length) {
        // Nested contour bands drawn as vector polygons, so every band edge stays crisp at any zoom
        // (a stretched raster overlay had turned them into soft gradients). Each swath is an
        // elongated pod along its storm track: smallest-hail band widest, each bigger band inside it.
        const bandsOf = (inch: number) => HAIL_SCALE.map((s, i) => ({ i, min: Math.max(s.min, 0.5) })).filter((s) => inch >= s.min || s.i === 0);
        const cosLat = (lat: number) => Math.max(0.2, Math.cos((lat * Math.PI) / 180));
        // Storm track: each pod points toward its nearest neighbouring cell, so bands stretch into
        // corridors and pinch off into separate cores instead of stacking as plain circles.
        const ang = blobs.map((b, i) => {
          let best = -1, bd = Infinity;
          blobs.forEach((o, j) => { if (i === j) return; const dx = (o.lng - b.lng) * cosLat(b.lat), dy = o.lat - b.lat, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = j; } });
          if (best < 0) return 0;
          const o = blobs[best];
          if (!o) return 0;
          return Math.atan2(o.lat - b.lat, (o.lng - b.lng) * cosLat(b.lat));
        });
        const ring = (b: { lat: number; lng: number }, A: number, B: number, a: number): [number, number][] => {
          const pts: [number, number][] = [];
          for (let k = 0; k < 30; k++) {
            const t2 = (k / 30) * Math.PI * 2;
            const dx = A * Math.cos(t2) * Math.cos(a) - B * Math.sin(t2) * Math.sin(a);
            const dy = A * Math.cos(t2) * Math.sin(a) + B * Math.sin(t2) * Math.cos(a);
            pts.push([b.lat + dy, b.lng + dx / cosLat(b.lat)]);
          }
          return pts;
        };
        for (let level = 0; level < HAIL_SCALE.length; level++) {
          const hits = blobs.map((b, i) => ({ b, i, bands: bandsOf(b.inches) })).filter((h) => level < h.bands.length);
          if (!hits.length) continue;
          for (const { b, i, bands } of hits) {
            const frac = (bands.length - level) / bands.length; // outer band full size, each core shrinks
            const r = b.r * frac;
            const band = bands[level];
            if (!band) continue;
            L.polygon(ring(b, r * 2.0, r * 0.66, ang[i] ?? 0), { stroke: false, fillColor: t(`--hail-${band.i + 1}`), fillOpacity: 1, interactive: false, pane: "hail" }).addTo(hailLayer);
          }
        }
        // Size under the cursor = the band actually painted there (same pod geometry as above):
        // outer yellow reads the small size, only the core reads the storm's peak size.
        sizeAt = (lat, lng) => {
          let best = 0;
          blobs.forEach((b, i) => {
            const a = ang[i] ?? 0, c = cosLat(b.lat);
            const dx = (lng - b.lng) * c, dy = lat - b.lat;
            const u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a);
            const e = Math.hypot(u / (b.r * 2.0), v / (b.r * 0.66));
            if (e > 1) return;
            const bands = bandsOf(b.inches), n = bands.length;
            const lvl = Math.min(n - 1, Math.floor(n - e * n));
            const size = lvl === n - 1 ? b.inches : bands[lvl]?.min ?? 0;
            if (size > best) best = size;
          });
          return best;
        };
      }
      hailLayer.addTo(map);
      L.control.layers(undefined, { "Hail swaths (size)": hailLayer }, { position: "bottomleft", collapsed: true }).addTo(map);
      const legend = new L.Control({ position: "bottomright" });
      legend.onAdd = () => {
        const box = L.DomUtil.create("div");
        if (visibleHail.length) box.classList.add("sb-hail-flash");
        box.style.cssText = "background:var(--card);color:var(--foreground);border:1px solid var(--border);border-radius:8px;padding:6px 8px;font-size:11px;line-height:1.2;box-shadow:var(--shadow-lift, 0 1px 3px rgb(0 0 0 / .15))";
        const h = document.createElement("div"); h.style.cssText = "font-weight:600;margin-bottom:4px"; h.textContent = visibleHail.length ? `Hail detected · ${visibleHail.length} radar cells · last 24h` : "Hail size · no cells loaded nearby"; box.appendChild(h);
        const row = document.createElement("div"); row.style.cssText = "display:flex;gap:2px;flex-wrap:nowrap";
        HAIL_SCALE.forEach((s, i) => {
          const cell = document.createElement("div"); cell.style.cssText = "text-align:center;min-width:30px;flex:0 0 auto;white-space:nowrap";
          const sw = document.createElement("div"); sw.style.cssText = `height:10px;border-radius:2px;background:var(--hail-${i + 1})`;
          const lb = document.createElement("div"); lb.style.cssText = "margin-top:2px;font-size:10px"; lb.textContent = s.label;
          cell.append(sw, lb); row.appendChild(cell);
        });
        box.appendChild(row);
        return box;
      };
      legend.addTo(map);
      // Cursor readout: while the mouse moves over a hail swath, a pill at the top of the map
      // shows the hail size under the cursor (largest size when swaths overlap), like hail maps do.
      if (blobs.length) {
        const readout = new L.Control({ position: "topleft" });
        let pill: HTMLDivElement | undefined;
        readout.onAdd = () => {
          pill = L.DomUtil.create("div");
          pill.style.cssText = "display:none;align-items:center;gap:6px;background:var(--card);color:var(--foreground);border:1px solid var(--border);border-radius:999px;padding:4px 10px;font-size:12px;font-weight:600;box-shadow:var(--shadow-lift, 0 1px 3px rgb(0 0 0 / .2));pointer-events:none;white-space:nowrap;margin-left:52px";
          return pill;
        };
        readout.addTo(map);
        map.on("mousemove", (e) => {
          if (!pill) return;
          const best = sizeAt(e.latlng.lat, e.latlng.lng);
          if (best > 0) {
            pill.style.display = "flex";
            pill.innerHTML = "";
            const sw = document.createElement("span");
            sw.style.cssText = `width:12px;height:12px;border-radius:3px;background:${hailColor(best)}`;
            const tx = document.createElement("span");
            tx.textContent = `Hail at cursor: ~${best.toFixed(2)}"`;
            pill.append(sw, tx);
          } else pill.style.display = "none";
        });
        map.on("mouseout", () => { if (pill) pill.style.display = "none"; });
      }
      // Storm playback: NEXRAD radar frames from 50 minutes ago to now, looped like a weather app.
      const offsets = [50, 45, 40, 35, 30, 25, 20, 15, 10, 5, 0];
      const frames = offsets.map((m) => L.tileLayer(`https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913${m ? `-m${String(m).padStart(2, "0")}m` : ""}/{z}/{x}/{y}.png`, { opacity: 0, zIndex: 400, maxNativeZoom: 10, className: "radar-smooth", attribution: "Radar loop: NEXRAD via Iowa Mesonet" }));
      let timer: number | undefined; let idx = 0;
      const player = new L.Control({ position: "topright" });
      player.onAdd = () => {
        const box = L.DomUtil.create("div");
        L.DomEvent.disableClickPropagation(box);
        box.style.cssText = "background:var(--card);color:var(--foreground);border:1px solid var(--border);border-radius:8px;padding:6px 8px;font-size:12px;display:flex;align-items:center;gap:8px;box-shadow:var(--shadow-lift, 0 1px 3px rgb(0 0 0 / .15))";
        const btn = document.createElement("button"); btn.type = "button";
        btn.style.cssText = "background:var(--primary);color:var(--primary-foreground);border-radius:6px;padding:4px 10px;font-weight:600;cursor:pointer";
        const lbl = document.createElement("span"); lbl.style.cssText = "min-width:92px;font-variant-numeric:tabular-nums";
        const idle = () => { btn.textContent = "▶ Play storm"; lbl.textContent = "Radar · last 50 min"; };
        idle();
        const show = () => { frames.forEach((f, i) => f.setOpacity(i === idx ? 0.55 : 0)); const m = offsets[idx]; lbl.textContent = m ? `${m} min ago` : "Now"; };
        btn.onclick = () => {
          if (timer) { window.clearInterval(timer); timer = undefined; frames.forEach((f) => f.remove()); if (baseRef.current !== "Storm radar") radar.addTo(map); idle(); return; }
          radar.remove();
          frames.forEach((f) => f.addTo(map)); idx = 0; show(); btn.textContent = "■ Stop";
          timer = window.setInterval(() => { idx = (idx + 1) % frames.length; show(); }, idx === frames.length - 1 ? 1500 : 700);
        };
        box.append(btn, lbl);
        return box;
      };
      player.addTo(map);
      for (const r of reports) {
        const radius = r.kind === "hail" ? Math.min(14, 4 + (Number(r.magnitude) || 100) / 40) : 6;
        const tip = document.createElement("div");
        const s = document.createElement("strong"); s.textContent = formatMagnitude(r);
        const p = document.createElement("div"); p.textContent = `${r.location}, ${r.county} Co., ${r.state} · ${formatReportDateTime(r)}`;
        tip.append(s, p);
        L.circleMarker([r.lat, r.lng], { radius, color: "#fff", fillColor: color[r.kind], fillOpacity: 1, weight: 2 }).bindTooltip(tip).addTo(map);
      }
      for (const c of pins) {
        const hit = c.hit;
        const size = hit ? formatMagnitude(hit.report).replace(" hail", "") : "";
        const pin = document.createElement("span");
        pin.className = `map-pin ${hit ? "map-pin-hit" : c.markerClass}`;
        pin.textContent = hit ? size : (c.icon ?? "⌂");
        if (c.repColor) pin.style.boxShadow = `0 0 0 2px var(--card), 0 0 0 4px ${c.repColor}`;
        const chip = c.repColor && c.repInitials ? `<span class="map-pin-rep" style="background:${c.repColor}">${c.repInitials}</span>` : "";
        const icon = L.divIcon({ className: "client-map-marker", html: pin.outerHTML + chip, iconSize: [hit ? 44 : 28, 38], iconAnchor: [hit ? 22 : 14, 35] });
        const tip = document.createElement("div");
        const n = document.createElement("strong"); n.textContent = c.name;
        const ad = document.createElement("div"); ad.textContent = c.address;
        const st = document.createElement("div");
        st.textContent = hit ? `${hit.report.location === "Simulated storm" ? "SIMULATED TEST · not a real storm · " : "Hail near · "}${formatMagnitude(hit.report)} · ${hit.miles.toFixed(1)} mi away · ${formatReportDateTime(hit.report)}` : (c.statusText ?? "Monitored · no hail nearby");
        st.style.fontWeight = hit ? "700" : "400";
        const mk = document.createElement("div"); mk.textContent = `Marker: ${c.marker}`;
        tip.append(n, ad, ...(c.rep ? [`Picked by: ${c.rep}`] : []), mk, st);
        L.marker([c.lat, c.lng], { icon, title: c.name, zIndexOffset: hit ? 1000 : 0 }).bindTooltip(tip).on("click", () => selectRef.current?.(c)).addTo(map);
      }
      if (home) {
        const hq = L.divIcon({ className: "client-map-marker", html: '<span class="map-pin map-pin-home">★</span>', iconSize: [28, 38], iconAnchor: [14, 35] });
        L.marker([home.lat, home.lng], { icon: hq, title: "Your company", zIndexOffset: 2000 }).bindTooltip(`Your company · ${home.address}`).addTo(map);
      }
      map.on("click", (e) => pickRef.current?.(e.latlng.lat, e.latlng.lng));
      if (pickRef.current) element.current.style.cursor = "crosshair";
      // First open: snap to the homes being monitored (unless a specific spot was requested).
      if (!fittedRef.current && !focusRef.current && pins.length) {
        fittedRef.current = true;
        const b = L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number]));
        if (pins.length === 1) map.setView(b.getCenter(), 13, { animate: false }); else map.fitBounds(b, { padding: [40, 40], maxZoom: 14, animate: false });
      }
      const resize = new ResizeObserver(() => map.invalidateSize()); resize.observe(element.current);
      updateHailCenter();
      teardown = () => { if (timer) window.clearInterval(timer); const ctr = map.getCenter(); viewRef.current = { center: [ctr.lat, ctr.lng], zoom: map.getZoom() }; element.current?.removeEventListener("wheel", onWheel); resize.disconnect(); map.remove(); mapRef.current = null; };
    });
    void build();
    const observer = new MutationObserver(() => { teardown?.(); teardown = undefined; void build(); });
    observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    return () => { disposed = true; teardown?.(); observer.disconnect(); };
  }, [reports, alerts, pins, home?.lat, home?.lng, visibleHail]);

  // Re-center when the company location changes.
  useEffect(() => {
    if (!home || fittedRef.current) return;
    viewRef.current = { center: [home.lat, home.lng], zoom: 9 };
    mapRef.current?.setView([home.lat, home.lng], 9, { animate: false });
  }, [home?.lat, home?.lng]);

  useEffect(() => {
    if (!focus) return;
    fittedRef.current=true;
    viewRef.current = { center: [focus.lat, focus.lng], zoom: focus.zoom };
    if(focus.bounds?.length&&mapRef.current){fittedFocusRef.current=focus;mapRef.current.fitBounds(focus.bounds,{padding:[40,40],maxZoom:12,animate:false});}
    else mapRef.current?.setView([focus.lat, focus.lng], focus.zoom, { animate: false });
  }, [focus]);

  return <div ref={element} style={{ height }} className="w-full overflow-hidden rounded-lg border border-border" aria-label="NOAA storm reports map" />;
}
