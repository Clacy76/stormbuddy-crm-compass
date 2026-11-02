import { describe, it, expect } from "vitest";
import { hailBand } from "./hail-colors";
describe("hail colour bands", () => {
  it("half-inch hail is the lightest yellow", () => expect(hailBand(0.5)).toBe(1));
  it("one-inch hail is orange", () => expect(hailBand(1)).toBe(3));
  it("bigger hail gets darker", () => { expect(hailBand(2)).toBe(5); expect(hailBand(3.25)).toBe(7); });
});
