/** Buddy Scope solar layout (copied from its RoofMap): Google's own suggested panel spots, best yield first. */
export type SolarPanelSpot = { lat: number; lng: number; portrait: boolean; azimuth: number; kwh: number; segment: number | null };
export type SolarLayout = { panels: SolarPanelSpot[]; panelHeightM: number; panelWidthM: number };

/** Reads the stored panel spots; older reports saved only yields, so they return null (no layout to draw). */
export function solarLayout(solar: unknown): SolarLayout | null {
  const s = solar as { panels?: unknown; panelHeightM?: unknown; panelWidthM?: unknown } | null;
  if (!s || !Array.isArray(s.panels) || !s.panels.length) return null;
  const panels = s.panels.filter((p): p is SolarPanelSpot => !!p && Number.isFinite((p as SolarPanelSpot).lat) && Number.isFinite((p as SolarPanelSpot).lng));
  if (!panels.length) return null;
  return { panels, panelHeightM: Number(s.panelHeightM) || 1.879, panelWidthM: Number(s.panelWidthM) || 1.045 };
}

/** Four lat/lng corners of one panel (Buddy Scope's formula: portrait = long side down-slope along azimuth). */
export function panelCorners(p: SolarPanelSpot, heightM: number, widthM: number): { lat: number; lng: number }[] {
  const mLat = 1 / 111320, mLng = mLat / Math.cos((p.lat * Math.PI) / 180);
  const along = (p.portrait ? heightM : widthM) / 2, across = (p.portrait ? widthM : heightM) / 2;
  const a = (p.azimuth * Math.PI) / 180;
  const ux = Math.sin(a), uy = Math.cos(a), vx = Math.cos(a), vy = -Math.sin(a);
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => ({ lat: p.lat + (i! * along * uy + j! * across * vy) * mLat, lng: p.lng + (i! * along * ux + j! * across * vx) * mLng }));
}
