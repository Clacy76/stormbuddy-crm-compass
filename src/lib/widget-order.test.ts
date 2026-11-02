import { describe, expect, it } from "vitest";
import { applyOrder, moveUnit } from "./widget-order";

const UNITS = ["roof", "roadmap", "map", "who", "activity"] as const;

describe("applyOrder", () => {
  it("returns default order with nothing saved", () => {
    expect(applyOrder(UNITS, null)).toEqual(["roof", "roadmap", "map", "who", "activity"]);
    expect(applyOrder(UNITS, [])).toEqual([...UNITS]);
  });

  it("puts a saved order first and keeps every panel", () => {
    expect(applyOrder(UNITS, ["map", "roof"])).toEqual(["map", "roof", "roadmap", "who", "activity"]);
  });

  it("drops panels that no longer exist and duplicates", () => {
    expect(applyOrder(UNITS, ["ghost", "who", "who", "map"])).toEqual(["who", "map", "roof", "roadmap", "activity"]);
  });
});

describe("moveUnit", () => {
  it("moves a panel to a new slot", () => {
    expect(moveUnit([...UNITS], 2, 0)).toEqual(["map", "roof", "roadmap", "who", "activity"]);
    expect(moveUnit([...UNITS], 0, 4)).toEqual(["roadmap", "map", "who", "activity", "roof"]);
  });

  it("ignores no-op and out-of-range moves", () => {
    expect(moveUnit([...UNITS], 1, 1)).toEqual([...UNITS]);
    expect(moveUnit([...UNITS], -1, 2)).toEqual([...UNITS]);
    expect(moveUnit([...UNITS], 2, 9)).toEqual([...UNITS]);
  });
});
