import { describe, it, expect } from "vitest";
import { linearByStructure } from "./roof-linear";
import { computeExterior } from "./exterior-math";

const row = (structure: string, inputs: any, created_at = "2026-11-01T00:00:00Z", roof_measurement_id: string | null = "r1") =>
  ({ id: structure + created_at, structure, kind: "roof_lines", created_at, roof_measurement_id, inputs, results: computeExterior("roof_lines", inputs).results });

describe("linear roof lengths", () => {
  it("auto-estimates like Buddy Scope from a footprint, leaving valleys uncomputed", () => {
    const s = linearByStructure([], [], 2000, 26.57, "r1")[0]!;
    expect(s.status).toBe("auto_estimate");
    expect(s.values.valleys).toBeUndefined();
    expect(s.values.ridge).toBeGreaterThan(0);
    expect(s.autoInputs!.style).toBe("gable");
    expect(linearByStructure([], [], 2000, 26.57, "r1", { "Main house": "hip" })[0]!.values.hips).toBeGreaterThan(0);
  });
  it("is 'not calculated' (not zero, not guessed) with no footprint and no saved lines", () => {
    const s = linearByStructure([], [], null, null, "r1")[0]!;
    expect(s.status).toBe("not_calculated");
    expect(s.values).toEqual({});
  });
  it("shows the saved Buddy Scope gable numbers exactly", () => {
    const s = linearByStructure([row("Main house", { long: 60, short: 30, rise: 6, style: "gable", wings: [] })], [], null, null, "r1")[0]!;
    expect(s.status).toBe("calculated");
    expect(s.values.ridge).toBe(60);
    expect(s.values.eaves).toBe(120);
    expect(s.values.hips).toBe(0);
    expect(s.values.rakes).toBeCloseTo(4 * 15 * Math.sqrt(1 + 0.25), 6);
  });
  it("keeps main house and detached garage separate", () => {
    const out = linearByStructure([
      row("Main house", { long: 60, short: 30, rise: 6, style: "hip", wings: [] }),
      row("Detached garage", { long: 24, short: 20, rise: 4, style: "gable", wings: [] }),
    ], [], null, null, "r1");
    expect(out.map((s) => s.structure).sort()).toEqual(["Detached garage", "Main house"]);
    expect(out.find((s) => s.structure === "Detached garage")!.values.ridge).toBe(24);
    expect(out.find((s) => s.structure === "Main house")!.values.ridge).toBe(30);
  });
  it("uses the latest save per structure and flags lines from an older report", () => {
    const s = linearByStructure([
      row("Main house", { long: 40, short: 20, rise: 6, style: "gable", wings: [] }, "2026-10-01T00:00:00Z", "old"),
      row("Main house", { long: 50, short: 20, rise: 6, style: "gable", wings: [] }, "2026-11-01T00:00:00Z", "old"),
    ], [], null, null, "r1")[0]!;
    expect(s.values.ridge).toBe(50);
    expect(s.stale).toBe(true);
  });
  it("ignores non-numeric fields instead of inventing them", () => {
    const s = linearByStructure([{ id: "x", structure: "Main house", kind: "roof_lines", created_at: "2026", inputs: {}, results: { ridge: 10, hips: "abc" } }], [], null, null)[0]!;
    expect(s.values).toEqual({ ridge: 10 });
  });
});

describe("6637 Putting Green Dr (saved Google report, no traced outlines)", () => {
  it("gives one Main house estimate from the 5,132 sq ft footprint, no detached structure invented", () => {
    const out = linearByStructure([], [], 5132.22752, 17.817734129447842, "98883518");
    expect(out).toHaveLength(1);
    const s = out[0]!;
    expect(s.structure).toBe("Main house");
    expect(s.perimeterBasis).toBe("estimated");
    expect(s.autoInputs!.rise).toBe(3.9);
    expect(s.values.ridge).toBe(s.autoInputs!.long);
    expect(s.values.eaves).toBe(2 * s.autoInputs!.long);
  });
});
