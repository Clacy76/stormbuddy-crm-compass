import type { LatLng } from "./roof-math";
import type { TraceFacet } from "./roof-trace";

export type ImageryProvider = "google_maps" | "upload";
export type CoverageReview = "not_reviewed" | "complete" | "partial" | "obstructed";

export interface UploadCalibration {
  metersPerPixel: number;
  centerLat: number;
  centerLng: number;
  pixelWidth: number;
  pixelHeight: number;
  northUpConfirmed: boolean;
}

export interface ImagerySelection {
  provider: ImageryProvider;
  referenceId?: string | undefined;
  coverageReview: CoverageReview;
  calibration?: UploadCalibration | null | undefined;
}

export interface ImageryReferenceMetadata {
  id: string;
  captureDate?: string | null;
  scaleDescription?: string | null;
  projection?: string | null;
  attribution: string;
  pixelWidth: number;
  pixelHeight: number;
}

export interface VisualSourceSnapshot {
  role: "visual";
  provider: ImageryProvider;
  providerLabel: string;
  captureDate: string | null;
  scale: string;
  projection: string;
  attribution: string;
  coverageReview: CoverageReview;
  referenceId?: string | undefined;
  calibrationStatus: "georeferenced_provider" | "user_calibrated" | "visual_only";
  calibration?: UploadCalibration | undefined;
  sourceSwitchEffect: "no_remeasurement_or_accuracy_claim";
  numericalSourceUnchanged: true;
}

export const IMAGERY_PROVIDER_CATALOG = [
  { id: "google_maps", label: "Google Maps", status: "Authorization required", detail: "New satellite tracing is disabled pending verified rights. Never combined with uploaded or specialist imagery.", action: "Rights review required" },
  { id: "upload", label: "Licensed / user-owned ortho", status: "Available separately", detail: "Private provider-separate view. Tracing requires permission evidence and explicit scale, center, dimensions and north-up calibration.", action: "Upload / measure" },
  { id: "apple_mapkit", label: "Apple MapKit", status: "Not connected", detail: "Requires verified Apple credentials, domain capability and applicable imagery terms. No Apple imagery is loaded.", action: "Setup required" },
  { id: "nearmap", label: "Nearmap", status: "Not connected", detail: "Coverage can provide survey dates and Tile API Web Mercator imagery. A licensed account, credentials and measurement rights remain unverified.", action: "Setup required" },
] as const;

const EARTH_METERS_PER_DEGREE = 111_320;

export function imageryBytesMatchMime(bytes: Uint8Array, mime: string): boolean {
  if (mime === "image/png") return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}

export function calibrationError(calibration?: Partial<UploadCalibration> | null): string | null {
  if (!calibration) return "This upload is visual-only. Enter explicit calibration before tracing over it.";
  const values = [calibration.metersPerPixel, calibration.centerLat, calibration.centerLng, calibration.pixelWidth, calibration.pixelHeight];
  if (!values.every((value) => typeof value === "number" && Number.isFinite(value))) return "Calibration values must be finite numbers.";
  if (calibration.metersPerPixel! <= 0 || calibration.metersPerPixel! > 100) return "Meters per pixel must be greater than 0 and no more than 100.";
  if (Math.abs(calibration.centerLat!) > 85 || Math.abs(calibration.centerLng!) > 180) return "Calibration center is outside the map.";
  if (!Number.isInteger(calibration.pixelWidth) || !Number.isInteger(calibration.pixelHeight) || calibration.pixelWidth! < 16 || calibration.pixelHeight! < 16 || calibration.pixelWidth! > 20_000 || calibration.pixelHeight! > 20_000) return "Image dimensions must be whole numbers between 16 and 20,000 pixels.";
  const widthM = calibration.metersPerPixel! * calibration.pixelWidth!;
  const heightM = calibration.metersPerPixel! * calibration.pixelHeight!;
  if (widthM < 1 || heightM < 1 || widthM > 10_000 || heightM > 10_000) return "Calibrated image width and height must each be between 1 and 10,000 meters.";
  if (calibration.northUpConfirmed !== true) return "Confirm that the reference is north-up; rotated or skewed screenshots cannot use this calibration.";
  return null;
}

/** North-up local-tangent bounds for an explicitly calibrated reference. */
export function uploadedImageBounds(calibration: UploadCalibration): { sw: LatLng; ne: LatLng } {
  const halfWidthM = calibration.metersPerPixel * calibration.pixelWidth / 2;
  const halfHeightM = calibration.metersPerPixel * calibration.pixelHeight / 2;
  const lngDegrees = halfWidthM / (EARTH_METERS_PER_DEGREE * Math.cos(calibration.centerLat * Math.PI / 180));
  const latDegrees = halfHeightM / EARTH_METERS_PER_DEGREE;
  return {
    sw: { lat: calibration.centerLat - latDegrees, lng: calibration.centerLng - lngDegrees },
    ne: { lat: calibration.centerLat + latDegrees, lng: calibration.centerLng + lngDegrees },
  };
}

export function uploadedPixelToPoint(x: number, y: number, calibration: UploadCalibration): LatLng {
  const eastMeters = (x - calibration.pixelWidth / 2) * calibration.metersPerPixel;
  const northMeters = (calibration.pixelHeight / 2 - y) * calibration.metersPerPixel;
  return {
    lat: calibration.centerLat + northMeters / EARTH_METERS_PER_DEGREE,
    lng: calibration.centerLng + eastMeters / (EARTH_METERS_PER_DEGREE * Math.cos(calibration.centerLat * Math.PI / 180)),
  };
}

export function uploadedPointToPixel(point: LatLng, calibration: UploadCalibration): { x: number; y: number } {
  const northMeters = (point.lat - calibration.centerLat) * EARTH_METERS_PER_DEGREE;
  const eastMeters = (point.lng - calibration.centerLng) * EARTH_METERS_PER_DEGREE * Math.cos(calibration.centerLat * Math.PI / 180);
  return { x: calibration.pixelWidth / 2 + eastMeters / calibration.metersPerPixel, y: calibration.pixelHeight / 2 - northMeters / calibration.metersPerPixel };
}

/** Uploaded screenshots cannot produce geometry until calibrated; new ortho reports cannot import Google-derived guides. */
export function imageryTraceError(selection: ImagerySelection, facets: TraceFacet[], googleTracingAuthorized = false): string | null {
  if (selection.provider === "google_maps") return googleTracingAuthorized ? null : "Google satellite tracing is disabled pending verified imagery-use rights.";
  if (facets.some((facet) => facet.source === "google-seeded")) return "Uploaded ortho reports cannot import Google-seeded guides. Trace directly on the separate uploaded image.";
  if (!selection.referenceId) return "Choose an uploaded reference for this comparison.";
  const invalid = calibrationError(selection.calibration);
  if (invalid) return invalid;
  const bounds = uploadedImageBounds(selection.calibration!);
  for (const facet of facets.filter((item) => item.source === "hand-traced" && item.included !== false)) {
    for (const point of facet.path) {
      if (point.lat < bounds.sw.lat || point.lat > bounds.ne.lat || point.lng < bounds.sw.lng || point.lng > bounds.ne.lng) return "Included facets must stay inside the calibrated reference image. Adjust the calibration or redraw the facet.";
    }
  }
  return null;
}

export function visualSourceSnapshot(selection: ImagerySelection, reference?: ImageryReferenceMetadata): VisualSourceSnapshot {
  if (selection.provider === "google_maps") return {
    role: "visual", provider: "google_maps", providerLabel: "Google Maps", captureDate: null,
    scale: "Georeferenced map tiles; ground scale varies with zoom and latitude",
    projection: "Web Mercator", attribution: "Google", coverageReview: selection.coverageReview,
    calibrationStatus: "georeferenced_provider", sourceSwitchEffect: "no_remeasurement_or_accuracy_claim", numericalSourceUnchanged: true,
  };
  if (!reference || reference.id !== selection.referenceId) throw new Error("Uploaded reference does not match the selected comparison source");
  const calibrated = !calibrationError(selection.calibration);
  return {
    role: "visual", provider: "upload", providerLabel: "Uploaded reference", captureDate: reference.captureDate ?? null,
    scale: calibrated ? `User-entered ${selection.calibration!.metersPerPixel} meters/pixel; north-up local-tangent approximation` : reference.scaleDescription?.trim() || "Unscaled visual reference",
    projection: calibrated ? "User-calibrated north-up local tangent" : reference.projection?.trim() || "Unknown / screenshot",
    attribution: reference.attribution, coverageReview: selection.coverageReview, referenceId: reference.id,
    calibrationStatus: calibrated ? "user_calibrated" : "visual_only",
    ...(calibrated ? { calibration: selection.calibration! } : {}),
    sourceSwitchEffect: "no_remeasurement_or_accuracy_claim", numericalSourceUnchanged: true,
  };
}
