import { newEstimateDetails, type EstimateDetails } from "./estimate-builder";

export type PlanEstimateSource = {
  planId: string; revision: number; title: string; savedAt: string; areaSqft: number; proposedWallFt: number;
  doors: number; windows: number; garageOpenings: number;
  /** Draft trade coordination counts from the same saved revision (conceptual; counts only). */
  trades?: { trade: string; label: string; counts: { label: string; qty: number }[]; routeCount: number; status: string }[];
};

/** Creates a new draft only after the user reviews and clicks; never mutates an existing estimate. */
export function newEstimateFromPlan(source: PlanEstimateSource): EstimateDetails {
  const details = newEstimateDetails("custom");
  const item = (desc: string, qty: number, unit: string) => ({ desc, qty, unit, materialPrice: 0, laborPrice: 0 });
  return {
    ...details,
    title: `${source.title} — concept estimate`,
    items: [
      item("Added floor area — concept plan; verify construction scope", source.areaSqft, "sq ft"),
      item("Proposed connected walls — concept plan", source.proposedWallFt, "linear ft"),
      ...(source.doors ? [item("Door openings — concept plan", source.doors, "opening")] : []),
      ...(source.windows ? [item("Window openings — concept plan", source.windows, "opening")] : []),
      ...(source.garageOpenings ? [item("Garage openings — concept plan", source.garageOpenings, "opening")] : []),
      ...(source.trades ?? []).flatMap((t) => t.counts.map((c) => item(`${t.label}: ${c.label} — coordination draft (review ${t.status}); scope by licensed trade`, c.qty, "each"))),
    ],
    measurementRefs: [{ id: `${source.planId}:revision-${source.revision}`, kind: "plan", label: `${source.title} · Plan Builder revision ${source.revision}`, createdAt: source.savedAt, quantity: source.areaSqft, unit: "sq ft" }],
    planSource: source,
    measurement: { ...details.measurement, mode: "saved", confirmed: false },
    scope: { ...details.scope, trade: "other", workScope: `Concept room addition/garage extension from ${source.title}, immutable Plan Builder revision ${source.revision}. Added area ${source.areaSqft} sq ft and ${source.proposedWallFt} linear ft of proposed walls. Verify field dimensions, structural design, openings, materials, labor, permits and pricing before completion.` },
    assumptions: "Concept drawing only; not for construction. Plan dimensions and any underlay calibration require field verification. No structural, code, permit, warranty or pricing determination is implied.",
  };
}
