import { tileLayer, type TileLayer } from "leaflet";

/** Raster dark basemap: keeps the Dark option usable without WebGL2 or an API key. */
export function darkMapLayer(): TileLayer {
  return tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
    subdomains: "abcd",
    maxZoom: 20,
    attribution: "© OpenStreetMap contributors · © CARTO",
  });
}
