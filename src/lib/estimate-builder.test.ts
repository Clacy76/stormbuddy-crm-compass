import { describe, expect, it } from "vitest";
import { estimateTotals, newEstimateDetails, proposalDetailsFromEstimate, proposalTransferMatches } from "./estimate-builder";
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
