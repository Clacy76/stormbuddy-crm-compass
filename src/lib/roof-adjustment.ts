import { avgPitchDegrees, type BoxPlane } from "./roof-math";

type ScanPlane = BoxPlane & { areaM2: number; groundAreaM2: number; azimuthDegrees: number };

/** Screen-coordinate rotation around a box center; does not change its area. */
export function rotateBoxPoint(point: { x: number; y: number }, center: { x: number; y: number }, degrees: number) {
  const angle = degrees * Math.PI / 180;
  const x = point.x - center.x, y = point.y - center.y;
  return { x: center.x + x * Math.cos(angle) - y * Math.sin(angle), y: center.y + x * Math.sin(angle) + y * Math.cos(angle) };
}

export const normalizeBoxRotation = (degrees: number) => ((degrees % 360) + 360) % 360;

/** One editing envelope, calibrated to the scan rather than the bounding rectangle's area. */
export function singleAdjustmentBox(planes: ScanPlane[]): ScanPlane[] {
  if (!planes.length) return [];
  const sw = { lat: Math.min(...planes.map((p) => p.sw.lat)), lng: Math.min(...planes.map((p) => p.sw.lng)) };
  const ne = { lat: Math.max(...planes.map((p) => p.ne.lat)), lng: Math.max(...planes.map((p) => p.ne.lng)) };
  const pitchDegrees = avgPitchDegrees(planes);
  const areaM2 = planes.reduce((sum, p) => sum + p.areaM2, 0);
  const groundAreaM2 = planes.reduce((sum, p) => sum + p.groundAreaM2, 0);
  return [{ sw, ne, pitchDegrees, azimuthDegrees: 0, areaM2, groundAreaM2,
    base: { sw: { ...sw }, ne: { ...ne }, pitchDegrees, areaM2, groundAreaM2 } }];
}