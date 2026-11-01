// Product entitlements and capabilities, not connected prototype services.
export const platformPerks = {
  buddyScope: {
    name: "BuddyScope",
    // StormBuddy-issued link: grants one free measurement.
    freeMeasurementUrl: "https://measurements.stormbuddy.co/",
    freeMeasurementLabel: "measurements.stormbuddy.co",
    freeMeasurementAllowance: 1,
    // Standalone destination: measurements are purchased there.
    paidMeasurementUrl: "https://buddyscope.co",
    paidMeasurementLabel: "buddyscope.co",
    portalLoginUrl: "https://app.stormbuddy.co/login",
    portalUnlimitedForStormBuddyClients: true,
  },
  marketplace: { vendors: true, lenders: true, financing: true, leadGeneration: true },
  academy: { name: "Storm Buddy University — SBU", loginUrl: "https://academy.stormbuddy.co/", businessScaling: true, salesTraining: true, teamTraining: true },
} as const;
