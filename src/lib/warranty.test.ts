import { describe, expect, it } from "vitest";
import { evaluateWarranty, type LineClassification } from "./warranty";
import type { MaterialLine } from "./supplier";

const cart: MaterialLine[] = [
  { sku: "GAF-HDZ", name: "Timberline HDZ", qty: 30, unit: "BDL", price: null },
  { sku: "GAF-START", name: "Pro-Start", qty: 2, unit: "EA", price: null },
  { sku: "GAF-DECK", name: "Deck-Armor", qty: 10, unit: "RL", price: null },
  { sku: "GAF-RIDGE", name: "Seal-A-Ridge", qty: 3, unit: "EA", price: null },
  { sku: "GAF-LEAK", name: "StormGuard", qty: 2, unit: "RL", price: null },
];
const verified = (category: LineClassification["category"], exactProductVerified: boolean | null = null): LineClassification => ({ category, manufacturerVerified: true, exactProductVerified });
const conditions = { contractorVerified: true, installationReviewed: true, registrationReviewed: true };
const base = { manufacturer: "GAF" as const, shingleProduct: "Timberline HDZ", warrantyTier: "system_plus", cart, classifications: [verified("field_shingle", true), verified("starter"), verified("deck_protection"), verified("ridge_cap"), verified("leak_barrier")], conditions };

describe("manufacturer warranty evidence", () => {
  it("requires four actual qualifying GAF System Plus accessory categories", () => {
    const result = evaluateWarranty(base);
    expect(result.outcome).toBe("review_ready");
    expect(result.presentAccessories).toHaveLength(4);
    expect(result.registrationStatus).toBe("pending");
  });
  it("flags a missing accessory category without inventing a quantity", () => {
    const result = evaluateWarranty({ ...base, classifications: base.classifications.map((c, i) => i === 4 ? { category: "other" as const, manufacturerVerified: null, exactProductVerified: null } : c) });
    expect(result.outcome).toBe("needs_verification");
    expect(result.findings.some((f) => f.kind === "missing" && f.text.includes("requires 4"))).toBe(true);
  });
  it("flags incompatible and unknown products instead of passing them", () => {
    const incompatible = evaluateWarranty({ ...base, classifications: base.classifications.map((c, i) => i === 1 ? { ...c, manufacturerVerified: false } : c) });
    expect(incompatible.findings.some((f) => f.kind === "incompatible")).toBe(true);
    const unknown = evaluateWarranty({ ...base, classifications: base.classifications.map((c, i) => i === 2 ? { ...c, manufacturerVerified: null } : c) });
    expect(unknown.outcome).toBe("needs_verification");
    expect(unknown.findings.some((f) => f.kind === "unknown")).toBe(true);
  });
  it("keeps TAMKO Heritage outside the sourced enhanced-system eligible products", () => {
    const result = evaluateWarranty({ ...base, manufacturer: "TAMKO", warrantyTier: "enhanced_system", shingleProduct: "Heritage" });
    expect(result.outcome).toBe("needs_verification");
    expect(result.findings.some((f) => f.kind === "incompatible" && f.text.includes("Heritage"))).toBe(true);
  });
  it("requires contractor, installation and registration conditions even when materials match", () => {
    const result = evaluateWarranty({ ...base, conditions: { contractorVerified: false, installationReviewed: false, registrationReviewed: false } });
    expect(result.outcome).toBe("needs_verification");
    expect(result.findings.filter((f) => f.kind === "condition")).toHaveLength(3);
    expect(result.registrationStatus).toBe("pending");
  });
  it("stores the exact manufacturer source version and verification date", () => {
    const result = evaluateWarranty(base);
    expect(result.source.version).toBe("RESWT162L · 03/2024 legal sample");
    expect(result.source.verifiedAt).toBe("2026-11-13");
    expect(result.source.url).toMatch(/^https:\/\/documents\.gaf\.com\//);
  });
});
