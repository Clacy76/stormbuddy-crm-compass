export interface GooglePropertyPoint {
  lat: number;
  lng: number;
}

export const GOOGLE_PROPERTY_ZOOM = 20;
export const GOOGLE_PROPERTY_WIDE_ZOOM = 18;

/** Supported Maps JavaScript display only: no geometry, markers, tracing, or map ID. */
export function googleSatelliteMapOptions(point: GooglePropertyPoint, zoom = GOOGLE_PROPERTY_ZOOM) {
  if (!validGooglePropertyPoint(point)) return null;
  return {
    center: { lat: point.lat, lng: point.lng },
    zoom,
    minZoom: 3,
    maxZoom: 22,
    mapTypeId: "satellite",
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: true,
    zoomControl: true,
    rotateControl: false,
    scaleControl: true,
    clickableIcons: false,
    gestureHandling: "greedy",
    internalUsageAttributionIds: ["gmp_git_agentskills_v1"],
    styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }],
  };
}

export function validGooglePropertyPoint(point: GooglePropertyPoint): boolean {
  return Number.isFinite(point.lat) && Number.isFinite(point.lng)
    && Math.abs(point.lat) <= 85 && Math.abs(point.lng) <= 180;
}

/** Solar planes and panel positions belong to the building center, not a possibly distant geocoder point. */
export function measurementDisplayCenter(
  geocoder: Partial<GooglePropertyPoint> | null,
  building: Partial<GooglePropertyPoint> | null,
  preferBuilding = true,
): GooglePropertyPoint | null {
  const buildingPoint = { lat: building?.lat ?? Number.NaN, lng: building?.lng ?? Number.NaN };
  if (preferBuilding && validGooglePropertyPoint(buildingPoint)) return buildingPoint;
  const geocoderPoint = { lat: geocoder?.lat ?? Number.NaN, lng: geocoder?.lng ?? Number.NaN };
  return validGooglePropertyPoint(geocoderPoint) ? geocoderPoint : null;
}

/** The same keyless, picture-only satellite embed already used on lead property maps. */
export function googleSatelliteEmbedUrl(point: GooglePropertyPoint) {
  if (!validGooglePropertyPoint(point)) return null;
  const params = new URLSearchParams({
    q: `${point.lat},${point.lng}`,
    z: String(GOOGLE_PROPERTY_ZOOM),
    t: "k",
    output: "embed",
  });
  return `https://maps.google.com/maps?${params.toString()}`;
}

/** Street View opens directly in Google Maps; no panorama is substituted for the property picture. */
export function googleStreetViewUrl(point: GooglePropertyPoint) {
  if (!validGooglePropertyPoint(point)) return null;
  const params = new URLSearchParams({
    api: "1",
    map_action: "pano",
    viewpoint: `${point.lat},${point.lng}`,
  });
  return `https://www.google.com/maps/@?${params.toString()}`;
}
