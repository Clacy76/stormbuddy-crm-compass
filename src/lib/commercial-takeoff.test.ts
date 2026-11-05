import { describe, expect, it } from "vitest";
import { computeTakeoff, defaultAssumptions, proposalTotals, validateSection } from "./commercial-takeoff";

const base = { area_sqft: 10000, perimeter_lf: 400, penetrations: 5, drains: 2 };
const qty = (t: ReturnType<typeof computeTakeoff>, k: string) => t.lines.find((l) => l.key === k)?.qty;

describe("commercial takeoff", () => {
  it("TPO rolls account for lap and waste", () => {
    // net roll = (10 - 0.5) × 100 = 950 sf; 10000 × 1.1 / 950 = 11.58 → 12
    const t = computeTakeoff({ ...base, roof_system: "TPO" }, defaultAssumptions("TPO"));
    expect(qty(t, "membrane")).toBe(12);
    expect(t.squares).toBe(100);
  });
  it("insulation boards, fasteners and plates", () => {
    const t = computeTakeoff({ ...base, roof_system: "TPO" }, defaultAssumptions("TPO"));
    expect(qty(t, "insulation")).toBe(313); // 10000/32 = 312.5
    expect(qty(t, "fasteners")).toBe(313 * 8);
    expect(qty(t, "plates")).toBe(313 * 8);
  });
  it("edge metal and flashing LF", () => {
    const t = computeTakeoff({ ...base, roof_system: "PVC" }, defaultAssumptions("PVC"));
    expect(qty(t, "edge_metal")).toBe(44); // 400×1.1/10
    expect(qty(t, "perimeter_flashing")).toBe(440);
    expect(qty(t, "pen_flashing")).toBe(20);
    expect(qty(t, "drains")).toBe(2);
  });
  it("cover board only when specified", () => {
    const a = defaultAssumptions("TPO");
    expect(qty(computeTakeoff({ ...base, roof_system: "TPO" }, a), "cover_board")).toBeUndefined();
    expect(qty(computeTakeoff({ ...base, roof_system: "TPO", cover_board: "1/2 HD ISO" }, a), "cover_board")).toBe(313);
  });
  it("coating gallons from dry mils and solids", () => {
    // wet mils 33.33, 48.12 sf/gal, 10000×1.05/48.12 = 218.2 → 219
    const t = computeTakeoff({ ...base, roof_system: "Coating" }, defaultAssumptions("Coating"));
    expect(qty(t, "coating")).toBe(219);
    expect(qty(t, "insulation")).toBeUndefined();
  });
  it("mod-bit uses plies", () => {
    // net = (3.28-0.25)×32.8 = 99.38; 10000×2×1.1/99.38 = 221.4 → 222
    const t = computeTakeoff({ ...base, roof_system: "Modified bitumen" }, defaultAssumptions("Modified bitumen"));
    expect(qty(t, "membrane")).toBe(222);
  });
  it("manual override wins and is flagged", () => {
    const t = computeTakeoff({ ...base, roof_system: "TPO" }, defaultAssumptions("TPO"), { membrane: 15 });
    const l = t.lines.find((x) => x.key === "membrane")!;
    expect(l.qty).toBe(15);
    expect(l.overridden).toBe(true);
  });
  it("validation rejects negatives and blank names", () => {
    expect(validateSection({ name: " ", area_sqft: -1 })).toEqual(["Section name is required.", "Area must be zero or more."]);
    expect(validateSection({ penetrations: 1.5 })).toContain("Penetrations must be a whole number.");
    const bad = computeTakeoff({ ...base, roof_system: "TPO" }, { ...defaultAssumptions("TPO"), lapIn: 200 });
    expect(bad.warnings).toContain("Lap must be smaller than the roll width.");
  });
  it("proposal totals never invent prices", () => {
    expect(proposalTotals([{ label: "a", qty: 2, unit: "ea", price: 10 }, { label: "b", qty: 5, unit: "ea", price: null }]))
      .toEqual({ subtotal: 20, unpriced: 1 });
  });
});
