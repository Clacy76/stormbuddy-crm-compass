import { useEffect, useRef } from "react";
import type { Circle, Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Territory } from "@/lib/outreach";

/** Same Esri street tiles and wheel behavior as the storm map, with one planning circle and no weather layers. */
export function OutreachMap({ territory, home, onPick }: { territory: Territory | null; home: { lat: number; lng: number }; onPick: (lat: number, lng: number) => void }) {
  const element = useRef<HTMLDivElement>(null), map = useRef<LeafletMap | null>(null), circle = useRef<Circle | null>(null);
  const pick = useRef(onPick); pick.current = onPick;
  const latest = useRef(territory); latest.current = territory;
  const draw = useRef<() => void>(() => undefined);
  useEffect(() => {
    let gone = false, resize: ResizeObserver | undefined;
    const node = element.current;
    const wheel = (e: WheelEvent) => {
      const m = map.current; if (!m || (!e.ctrlKey && !e.metaKey)) return;
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      m.setZoomAround(m.mouseEventToLatLng(e), Math.max(m.getMinZoom(), Math.min(m.getMaxZoom(), m.getZoom() - dy * 0.003)), { animate: false });
    };
    void import("leaflet").then((L) => {
      if (gone || !node) return;
      const m = L.map(node, { center: [home.lat, home.lng], zoom: 11, minZoom: 3, maxZoom: 18, zoomSnap: 0.25, zoomDelta: 0.5, scrollWheelZoom: false, zoomControl: false });
      map.current = m;
      L.control.zoom({ position: "bottomright" }).addTo(m);
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, attribution: "© Esri World Street Map" }).addTo(m);
      m.on("click", (e) => pick.current(e.latlng.lat, e.latlng.lng));
      node.addEventListener("wheel", wheel, { passive: false });
      draw.current = () => {
        circle.current?.remove(); circle.current = null;
        const t = latest.current; if (!t) return;
        circle.current = L.circle([t.lat, t.lng], { radius: t.miles * 1609.34, className: "outreach-area" }).addTo(m);
        m.fitBounds(circle.current.getBounds(), { padding: [24, 24], animate: false });
      };
      resize = new ResizeObserver(() => m.invalidateSize({ pan: false, animate: false })); resize.observe(node);
      draw.current();
    });
    return () => { gone = true; resize?.disconnect(); node?.removeEventListener("wheel", wheel); map.current?.remove(); map.current = null; circle.current = null; draw.current = () => undefined; };
    // The map is built once; later territory changes only redraw the circle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { draw.current(); }, [territory?.lat, territory?.lng, territory?.miles]);
  return <div ref={element} role="application" aria-label="Territory map. Click to move the planning circle." className="h-full w-full" />;
}
