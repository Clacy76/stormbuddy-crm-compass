export interface ImageryRights {
  googleSolarUseReviewed: boolean;
  googleTracing: boolean;
  googleAdjustments: boolean;
}

/** Address measurement uses the configured provider connection; satellite tracing still requires separate verified rights. */
export function imageryRightsFromFlags(flags: Record<string, string | undefined>): ImageryRights {
  return {
    googleSolarUseReviewed: flags["GOOGLE_SOLAR_ENERGY_USE_AUTHORIZED"] === "verified",
    googleTracing: flags["GOOGLE_MAPS_TRACING_AUTHORIZED"] === "verified",
    googleAdjustments: flags["GOOGLE_MAPS_TRACING_AUTHORIZED"] === "verified",
  };
}

export const GOOGLE_SOLAR_USE_REVIEW_MESSAGE = "Owner setup: applicable Google Solar rights for general roofing measurements remain unverified. Address measurement stays available through the configured provider connection; this notice is not an authorization or accuracy claim.";
export const GOOGLE_TRACING_RIGHTS_MESSAGE = "Google satellite tracing and map-based box editing are paused pending verified imagery-use rights. Use a separate licensed or user-owned ortho reference; historical reports remain available.";
