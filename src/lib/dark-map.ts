import { setWorkerUrl } from 'maplibre-gl';
import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
export function darkMapLayer(){
 setWorkerUrl(workerUrl);
 return maplibreGL({style:'https://tiles.openfreemap.org/styles/dark',attributionControl:{customAttribution:'© OpenFreeMap · © OpenStreetMap contributors'}});
}