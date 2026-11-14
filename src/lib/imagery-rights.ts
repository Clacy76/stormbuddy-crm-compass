export interface ImageryRights {
  googleSolarMeasurement: boolean;
  googleTracing: boolean;
  googleAdjustments: boolean;
}

/** Fail closed unless the applicable agreement has actually been reviewed and the corresponding server flag is set. */
export function imageryRightsFromFlags(flags: Record<string, string | undefined>): ImageryRights {
  return {
    googleSolarMeasurement: flags["GOOGLE_SOLAR_ENERGY_USE_AUTHORIZED"] === "verified",
    googleTracing: flags["GOOGLE_MAPS_TRACING_AUTHORIZED"] === "verified",
    googleAdjustments: flags["GOOGLE_MAPS_TRACING_AUTHORIZED"] === "verified",
  };
}

export const GOOGLE_SOLAR_RIGHTS_MESSAGE = "New Google Solar measurements are paused. The current service terms limit Solar API use to energy-system feasibility, design, installation, and related downstream transactions. General roofing use needs verified applicable authorization.";
export const GOOGLE_TRACING_RIGHTS_MESSAGE = "Google satellite tracing and map-based box editing are paused pending verified imagery-use rights. Use a separate licensed or user-owned ortho reference; historical reports remain available.";
