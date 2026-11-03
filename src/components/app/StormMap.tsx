import { useEffect, useRef } from "react";
import { HAIL_SCALE, hailBand } from "@/lib/hail-colors";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { HailCell } from "@/lib/mrms";
import { formatMagnitude, formatReportTime, type StormReport, type WeatherAlert } from "@/lib/noaa";

export interface MapPin { id: string; name: string; address: string; lat: number; lng: number; marker: string; markerClass: string; hit?: { report: StormReport; miles: number } | undefined; /** Glyph for a pin that isn't a lead, e.g. a checked address. */ icon?: string | undefined; /** Replaces the "Monitored · no hail nearby" tooltip line. */ statusText?: string | undefined; /** Sales rep who picked this home, plus their color and initials chip. */ rep?: string | undefined; repColor?: string | undefined; repInitials?: string | undefined }
export interface StormMapFocus { lat: number; lng: number; zoom: number; key: number }

// Real NOAA reports and NWS alerts on OpenStreetMap; Leaflet loads only after hydration.
export function StormMap({ reports, alerts, pins, focus, home, height = 520, onPick, onSelectPin, liveHail = [] }: { onPick?: (lat: number, lng: number) => void; onSelectPin?: (pin: MapPin) => void; liveHail?: HailCell[]; reports: StormReport[]; alerts: WeatherAlert[]; pins: MapPin[]; focus: StormMapFocus | null; home?: { lat: number; lng: number; address: string }; height?: number | string }) {
  const element = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const baseRef = useRef("Light");
  const fittedRef = useRef(false);
  const pickRef = useRef(onPick); pickRef.current = onPick;
  const selectRef = useRef(onSelectPin); selectRef.current = onSelectPin;
  const viewRef = useRef<{ center: [number, number]; zoom: number }>(home ? { center: [home.lat, home.lng], zoom: 9 } : { center: [38.5, -96], zoom: 4 });

  useEffect(() => {
    let disposed = false;
    let teardown: (() => void) | undefined;
    const build = () => import("leaflet").then((L) => {
      if (disposed || !element.current) return;
      const map = L.map(element.current, { center: viewRef.current.center, zoom: viewRef.current.zoom, scrollWheelZoom: false, preferCanvas: true });
      // Plain wheel scrolls the page; zoom only when Ctrl (or pinch, which arrives as ctrl+wheel) is held.
      const onWheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); if (e.deltaY < 0) map.zoomIn(); else map.zoomOut(); };
      element.current.addEventListener("wheel", onWheel, { passive: false });
      mapRef.current = map;
      const data = " · Data: NOAA SPC & NWS";
      // Clean light basemap (pale land, county borders, road shields) to match a hail-map look.
      const light = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "© Esri World Topo" + data });
      const street = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap contributors" + data });
      const satellite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar" + data });
      const hybridLabels = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19 });
      const hybrid = L.layerGroup([L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri" + data }), hybridLabels]);
      const terrain = L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 17, attribution: "© OpenTopoMap, OpenStreetMap" + data });
      const dark = L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", { maxZoom: 19, attribution: "© OpenStreetMap, © CARTO" + data });
      const radar = L.tileLayer("https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png", { opacity: 0.6, maxNativeZoom: 8, className: "radar-smooth", attribution: "Radar: NEXRAD via Iowa Mesonet" });
      const storm = L.layerGroup([L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", { maxZoom: 19, attribution: "© CARTO" + data }), L.tileLayer("https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png", { opacity: 0.7, maxNativeZoom: 8, className: "radar-smooth", attribution: "Radar: NEXRAD" })]);
      const bases: Record<string, L.Layer> = { "Light": light, "Street": street, "Satellite": satellite, "Satellite + labels": hybrid, "Terrain": terrain, "Dark": dark, "Storm radar": storm };
      (bases[baseRef.current] ?? street).addTo(map);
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
      const hailLayer = L.layerGroup();
      const blobs: { lat: number; lng: number; inches: number; r: number }[] = liveHail.map((c) => ({ lat: c.lat, lng: c.lng, inches: c.inches, r: 0.14 }));
      for (const r of reports) if (r.kind === "hail") { const inch = (Number(r.magnitude) || 100) / 100; blobs.push({ lat: r.lat, lng: r.lng, inches: inch, r: 0.07 + inch * 0.05 }); }
      if (blobs.length) {
        const pad = 0.5;
        const minLat = Math.min(...blobs.map((b) => b.lat)) - pad, maxLat = Math.max(...blobs.map((b) => b.lat)) + pad;
        const minLng = Math.min(...blobs.map((b) => b.lng)) - pad, maxLng = Math.max(...blobs.map((b) => b.lng)) + pad;
        const ppd = Math.min(220, 2400 / Math.max(maxLat - minLat, maxLng - minLng)); // pixels per degree, capped canvas size
        const cv = document.createElement("canvas");
        cv.width = Math.ceil((maxLng - minLng) * ppd); cv.height = Math.ceil((maxLat - minLat) * ppd);
        const ctx = cv.getContext("2d");
        if (ctx) {
          // Nested contour bands, crisp like a hail-map isopleth chart: every swath is an elongated
          // pod along its storm track, its smallest-hail band widest, each bigger band nested inside
          // it. Each size band is composited as one uniform-opacity layer, so overlapping storms
          // merge into a single clean band instead of blending into a muddy blob.
          const bandsOf = (inch: number) => HAIL_SCALE.map((s, i) => ({ i, min: Math.max(s.min, 0.5) })).filter((s) => inch >= s.min || s.i === 0);
          const px = (b: { lat: number; lng: number }): [number, number] => [(b.lng - minLng) * ppd, (maxLat - b.lat) * ppd];
          // Storm track: each pod points toward its nearest neighbouring cell, so bands stretch into
          // corridors and pinch off into separate cores instead of stacking as plain circles.
          const ang = blobs.map((b, i) => {
            let best = -1, bd = Infinity;
            blobs.forEach((o, j) => { if (i === j) return; const dx = o.lng - b.lng, dy = o.lat - b.lat, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = j; } });
            if (best < 0) return 0;
            const [x, y] = px(b), [ox, oy] = px(blobs[best]!);
            return Math.atan2(oy - y, ox - x);
          });
          for (let level = 0; level < HAIL_SCALE.length; level++) {
            const hits = blobs.map((b, i) => ({ b, i, bands: bandsOf(b.inches) })).filter((h) => level < h.bands.length);
            if (!hits.length) continue;
            const tmp = document.createElement("canvas"); tmp.width = cv.width; tmp.height = cv.height;
            const tc = tmp.getContext("2d"); if (!tc) continue;
            for (const { b, i, bands } of hits) {
              const frac = (bands.length - level) / bands.length; // outer band full size, each core shrinks
              const r = Math.max(2, b.r * ppd * frac);
              tc.fillStyle = t(`--hail-${bands[level]!.i + 1}`);
              tc.beginPath();
              tc.ellipse(px(b)[0], px(b)[1], r * 2.0, r * 0.66, ang[i] ?? 0, 0, Math.PI * 2);
              tc.fill();
            }
            ctx.globalAlpha = Math.min(0.9, 0.45 + level * 0.14); // outer envelope faintest, cores strongest
            ctx.drawImage(tmp, 0, 0);
          }
          ctx.globalAlpha = 1;
          if (!map.getPane("swaths")) { const p = map.createPane("swaths"); p.style.zIndex = "350"; p.style.pointerEvents = "none"; }
          L.imageOverlay(cv.toDataURL(), [[minLat, minLng], [maxLat, maxLng]], { opacity: 0.9, interactive: false, pane: "swaths" }).addTo(hailLayer);
        }
        // Invisible hover targets so the size is still readable on hover.
        for (const b of blobs) L.circle([b.lat, b.lng], { radius: b.r * 111000 * 0.8, stroke: false, fillOpacity: 0 }).bindTooltip(`Hail ~${b.inches.toFixed(2)}"`).addTo(hailLayer);
      }
      hailLayer.addTo(map);
      L.control.layers(undefined, { "Hail swaths (size)": hailLayer }, { position: "bottomleft", collapsed: true }).addTo(map);
      const legend = new L.Control({ position: "bottomright" });
      legend.onAdd = () => {
        const box = L.DomUtil.create("div");
        box.style.cssText = "background:var(--card);color:var(--foreground);border:1px solid var(--border);border-radius:8px;padding:6px 8px;font-size:11px;line-height:1.2;box-shadow:var(--shadow-lift, 0 1px 3px rgb(0 0 0 / .15))";
        const h = document.createElement("div"); h.style.cssText = "font-weight:600;margin-bottom:4px"; h.textContent = liveHail.length ? "Hail size (last 24h)" : "Hail size · none in last 24h"; box.appendChild(h);
        const row = document.createElement("div"); row.style.cssText = "display:flex;gap:2px";
        HAIL_SCALE.forEach((s, i) => {
          const cell = document.createElement("div"); cell.style.cssText = "text-align:center;width:30px";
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
          const cosLat = Math.cos((e.latlng.lat * Math.PI) / 180);
          let best = 0;
          for (const b of blobs) {
            if (b.inches <= best) continue;
            const dLat = e.latlng.lat - b.lat, dLng = (e.latlng.lng - b.lng) * cosLat;
            const reach = b.r * 1.3; // a little forgiving past the painted edge
            if (dLat * dLat + dLng * dLng <= reach * reach) best = b.inches;
          }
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
      const frames = offsets.map((m) => L.tileLayer(`https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913${m ? `-m${String(m).padStart(2, "0")}m` : ""}/{z}/{x}/{y}.png`, { opacity: 0, zIndex: 400, maxNativeZoom: 8, className: "radar-smooth", attribution: "Radar loop: NEXRAD via Iowa Mesonet" }));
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
        const show = () => { frames.forEach((f, i) => f.setOpacity(i === idx ? 0.75 : 0)); const m = offsets[idx]; lbl.textContent = m ? `${m} min ago` : "Now"; };
        btn.onclick = () => {
          if (timer) { window.clearInterval(timer); timer = undefined; frames.forEach((f) => f.remove()); idle(); return; }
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
        const p = document.createElement("div"); p.textContent = `${r.location}, ${r.county} Co., ${r.state} · ${formatReportTime(r.time)}`;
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
        st.textContent = hit ? `Hit by ${formatMagnitude(hit.report)} · ${hit.miles.toFixed(1)} mi away · ${formatReportTime(hit.report.time)}` : (c.statusText ?? "Monitored · no hail nearby");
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
      if (!fittedRef.current && !focus && pins.length) {
        fittedRef.current = true;
        const b = L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number]));
        if (pins.length === 1) map.setView(b.getCenter(), 13); else map.fitBounds(b, { padding: [40, 40], maxZoom: 14 });
      }
      const resize = new ResizeObserver(() => map.invalidateSize()); resize.observe(element.current);
      teardown = () => { if (timer) window.clearInterval(timer); const ctr = map.getCenter(); viewRef.current = { center: [ctr.lat, ctr.lng], zoom: map.getZoom() }; element.current?.removeEventListener("wheel", onWheel); resize.disconnect(); map.remove(); mapRef.current = null; };
    });
    void build();
    const observer = new MutationObserver(() => { teardown?.(); teardown = undefined; void build(); });
    observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    return () => { disposed = true; teardown?.(); observer.disconnect(); };
  }, [reports, alerts, pins, home?.lat, home?.lng, liveHail]);

  // Re-center when the company location changes.
  useEffect(() => {
    if (!home || fittedRef.current) return;
    viewRef.current = { center: [home.lat, home.lng], zoom: 9 };
    mapRef.current?.setView([home.lat, home.lng], 9);
  }, [home?.lat, home?.lng]);

  useEffect(() => {
    if (!focus) return;
    viewRef.current = { center: [focus.lat, focus.lng], zoom: focus.zoom };
    mapRef.current?.setView([focus.lat, focus.lng], focus.zoom);
  }, [focus]);

  return <div ref={element} style={{ height }} className="w-full overflow-hidden rounded-lg border border-border" aria-label="NOAA storm reports map" />;
}
