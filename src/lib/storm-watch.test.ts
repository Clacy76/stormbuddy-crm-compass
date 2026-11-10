import { describe, expect, it } from "vitest";
import { repRoster } from "./storm-watch";

describe("rep roster", () => {
  it("groups missing and blank rep names as Unassigned instead of crashing", () => {
    expect(repRoster([{ id: "a" }, { id: "b", rep: null }, { id: "c", rep: " " }, { id: "d", rep: "Nathan" }])).toEqual(expect.arrayContaining([
      expect.objectContaining({ rep: "Unassigned", count: 3 }),
      expect.objectContaining({ rep: "Nathan", count: 1 }),
    ]));
  });
});
