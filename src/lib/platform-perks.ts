// Product entitlements and capabilities, not connected prototype services.
export const platformPerks = {
  marketplace: { vendors: true, lenders: true, financing: true, leadGeneration: true },
  academy: { name: "Storm Buddy University — SBU", loginUrl: "https://academy.stormbuddy.co/", businessScaling: true, salesTraining: true, teamTraining: true },
} as const;
