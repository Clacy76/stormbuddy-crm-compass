import type { ReportKind, StormReport } from "@/lib/noaa";

export type WeatherFocusMode = "all" | "hail" | "wind";

export interface WeatherLayerChoices {
  precipitation: boolean;
  hailEstimates: boolean;
  reports: boolean;
  warnings: boolean;
}

export function weatherModeForKind(kind: unknown): WeatherFocusMode | undefined {
  return kind === "hail" || kind === "wind" ? kind : undefined;
}

export function parseWeatherFocusMode(value: unknown): WeatherFocusMode | undefined {
  return value === "all" || value === "hail" || value === "wind" ? value : undefined;
}

/** Focus overrides visibility only; the caller keeps the prior choices for Show All Weather. */
export function weatherLayerVisibility(mode: WeatherFocusMode, previous: WeatherLayerChoices): WeatherLayerChoices {
  if (mode === "hail") return { precipitation: false, hailEstimates: true, reports: true, warnings: false };
  if (mode === "wind") return { precipitation: false, hailEstimates: false, reports: true, warnings: false };
  return previous;
}

/** Focused report markers retain their real report type; no geometry or report is created. */
export function reportsForWeatherMode<T extends StormReport>(reports: T[], mode: WeatherFocusMode): T[] {
  return mode === "all" ? reports : reports.filter((report) => report.kind === mode);
}

export function focusedReportKinds(mode: WeatherFocusMode): Record<ReportKind, boolean> {
  return { hail: mode !== "wind", wind: mode !== "hail", tornado: mode === "all" };
}
