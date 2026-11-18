import { describe, expect, it } from "vitest";
import { newEstimateFromPlan } from "./plan-estimate";
import { estimateChecklist } from "./estimate-builder";

const source = { planId: "plan-1", revision: 3, title: "12 x 20 garage", savedAt: "2026-11-18T20:00:00Z", areaSqft: 240, proposedWallFt: 64, doors: 1, windows: 2, garageOpenings: 1 };
describe("Plan Builder estimate handoff", () => {
  it("creates a separate draft with exact quantities and immutable revision provenance", () => {
    const details = newEstimateFromPlan(source);
    expect(details.items.map((item) => [item.qty, item.unit])).toEqual([[240, "sq ft"], [64, "linear ft"], [1, "opening"], [2, "opening"], [1, "opening"]]);
    expect(details.items.every((item) => item.materialPrice === 0 && item.laborPrice === 0)).toBe(true);
    expect(details.planSource).toEqual(source); expect(details.measurementRefs[0]).toMatchObject({ kind: "plan", id: "plan-1:revision-3", quantity: 240 });
    expect(details.measurement).toMatchObject({ mode: "saved", confirmed: false });
  });

  it("still requires human measurement review, prices and the full guided checklist", () => {
    const details = newEstimateFromPlan(source), steps = estimateChecklist(details);
    expect(steps.find((step) => step.id === "measurements")!.missing).toContain("Confirm the quantities were reviewed for this property.");
    expect(steps.find((step) => step.id === "materials")!.missing.length).toBeGreaterThan(0);
    expect(steps.find((step) => step.id === "labor")!.missing.length).toBeGreaterThan(0);
  });
});
