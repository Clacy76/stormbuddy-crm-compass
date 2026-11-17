import { describe, expect, it } from "vitest";
import { estimateCanComplete, estimateChecklist, estimateTotals, newEstimateDetails, proposalDetailsFromEstimate, proposalTransferMatches } from "./estimate-builder";
import { totals as proposalTotals } from "./proposal-builder";

describe("draft estimate builder", () => {
  it("separates material and labor, then applies waste, markup, discount and tax in order", () => {
    const result = estimateTotals({
      items: [{ desc: "Roof", qty: 10, unit: "sq", materialPrice: 100, laborPrice: 50 }],
      wastePct: 10, markupPct: 20, discount: 120, taxPct: 10,
    });
    expect(result).toEqual({ material: 1000, labor: 500, waste: 100, markup: 320, subtotal: 1920, discount: 120, tax: 180, total: 1980 });
  });

  it("never invents replacement quantities or prices when measurements are missing", () => {
    const roof = newEstimateDetails("roof_replacement");
    const siding = newEstimateDetails("siding_replacement");
    expect(roof.items.slice(0, 3).every((item) => item.qty === 0 && item.materialPrice === 0 && item.laborPrice === 0)).toBe(true);
    expect(siding.items.slice(0, 2).every((item) => item.qty === 0 && item.materialPrice === 0 && item.laborPrice === 0)).toBe(true);
    expect(estimateTotals(roof).total).toBe(0);
  });

  it("uses supplied saved-measurement quantities without adding prices", () => {
    const roof = newEstimateDetails("roof_replacement", { roofSquares: 28.67 });
    expect(roof.items[0]?.qty).toBe(28.67);
    expect(roof.items[1]?.materialPrice).toBe(0);
    expect(roof.items[1]?.laborPrice).toBe(0);
  });

  it("transfers exact items, subtotal, tax and total to a proposal", () => {
    const estimate = newEstimateDetails("roof_replacement", { roofSquares: 24.33 });
    estimate.items = estimate.items.map((item, index) => ({ ...item, materialPrice: 100 + index, laborPrice: 50 + index }));
    estimate.wastePct = 12;
    estimate.markupPct = 18;
    estimate.discount = 250;
    estimate.taxPct = 8.25;
    const proposal = proposalDetailsFromEstimate(estimate);
    const before = estimateTotals(estimate);
    const after = proposalTotals(proposal);
    expect(after.subtotal).toBe(before.subtotal);
    expect(after.tax).toBe(before.tax);
    expect(after.total).toBe(before.total);
    expect(proposal.items[0]).toMatchObject({ desc: estimate.items[0]!.desc, qty: 24.33, unit: "sq", price: 150 });
    expect(proposal.items.some((item) => item.desc === "Material waste (12%)")).toBe(true);
    expect(proposal.items.some((item) => item.desc === "Estimate markup (18%)")).toBe(true);
    expect(proposalTransferMatches(estimate)).toBe(true);
    expect(proposal.intro).not.toContain(estimate.notes);
  });

  it("keeps a new draft incomplete while preserving its exact checklist progress", () => {
    const estimate = newEstimateDetails("roof_replacement");
    estimate.currentStep = 4;
    expect(estimateCanComplete(estimate)).toBe(false);
    expect(estimate.currentStep).toBe(4);
    expect(estimateChecklist(estimate).find((step) => step.id === "measurements")?.missing).toContain("Choose saved measurements, manual verified entry, or N/A.");
  });

  it("allows contextual N/A, optional photos and manual verified measurements without invented data", () => {
    const estimate = newEstimateDetails("custom");
    estimate.scope = { ...estimate.scope, trade: "other", workScope: "Customer-requested exterior repair; site verification noted." };
    estimate.measurement = { mode: "manual", confirmed: true, source: "On-site tape measure", measuredAt: "2026-11-17", naReason: "" };
    estimate.items = [{ desc: "Reviewed repair", qty: 1, unit: "job", materialPrice: 0, laborPrice: 100 }];
    estimate.materials = { mode: "na", naReason: "Customer supplied the remaining matching material." };
    estimate.costs = { tearOff: { status: "na", note: "" }, disposal: { status: "included", note: "Included in reviewed repair line" }, access: { status: "na", note: "" }, permits: { status: "na", note: "" }, other: { status: "na", note: "" } };
    estimate.tax = { mode: "na", note: "Customer confirmed exempt; documentation to be checked before proposal." };
    estimate.assumptions = "No coverage, warranty eligibility or unseen damage assumed.";
    expect(estimate.photos.mode).toBe("optional");
    expect(estimateCanComplete(estimate)).toBe(true);
    expect(estimateTotals(estimate).total).toBe(100);
  });

  it("requires insurance context and unavailable-photo explanations only when selected", () => {
    const estimate = newEstimateDetails("roof_repair");
    estimate.scope.projectType = "insurance";
    estimate.photos.mode = "unavailable";
    const messages = estimateChecklist(estimate).flatMap((step) => step.missing);
    expect(messages).toContain("Enter the claim reference or explain why it is unavailable.");
    expect(messages).toContain("Explain why applicable photos are unavailable.");
    estimate.scope.insuranceNote = "Customer has not supplied the claim reference.";
    estimate.photos.note = "Customer will provide photos before the proposal.";
    expect(estimateChecklist(estimate).flatMap((step) => step.missing)).not.toContain("Enter the claim reference or explain why it is unavailable.");
  });

  it("requires an explicit explanation for a legitimate zero total", () => {
    const estimate = newEstimateDetails("custom");
    estimate.zeroTotalReason = "No-charge goodwill inspection requested by the owner.";
    expect(estimateChecklist(estimate).find((step) => step.id === "pricing")?.missing).not.toContain("Explain the legitimate zero total or enter reviewed prices.");
  });

  it("caps discounts at subtotal and preserves fractional-quantity transfer rounding", () => {
    const estimate = newEstimateDetails("custom");
    estimate.items = [{ desc: "Fractional", qty: 0.333, unit: "lot", materialPrice: 10.01, laborPrice: 20.02 }];
    estimate.discount = 99999;
    estimate.wastePct = 7.5;
    estimate.markupPct = 12.5;
    estimate.taxPct = 6.75;
    const before = estimateTotals(estimate);
    expect(before.discount).toBe(before.subtotal);
    expect(before.total).toBe(0);
    expect(proposalTransferMatches(estimate)).toBe(true);
  });
});
