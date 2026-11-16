import { layerGroup, tileLayer, type LayerGroup } from "leaflet";

/** Raster dark basemap: keeps the Dark option usable without WebGL2 or an API key. */
export function darkMapLayer(): LayerGroup {
  const options = {
    maxNativeZoom: 16,
    maxZoom: 19,
  } as const;
  return layerGroup([
    tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
      ...options,
      attribution: "© Esri, DeLorme, NAVTEQ",
    }),
    tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}", options),
  ]);
}
