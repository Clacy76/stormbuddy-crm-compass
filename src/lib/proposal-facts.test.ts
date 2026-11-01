import { describe, expect, it } from "vitest";
import { mergePhotoNames, proposalHailSummary } from "./proposal-facts";

describe("proposal facts", () => {
  it("counts only hail within 3 miles as an impact day", () => {
    const s = proposalHailSummary([
      { day: "2025-03-25", bands: [null, 0.5, 1, 2] },
      { day: "2026-03-06", bands: [null, null, null, 0.75] },
      { day: "2025-08-12", bands: [1, 1, 1, 1] },
    ]);
    expect(s.impactDays).toBe(2);
    expect(s.mostRecent).toBe("2025-08-12");
    expect(s.biggestAtHome).toEqual({ day: "2025-08-12", inches: 1 });
  });
  it("uses saved lead photos when no chat photos are attached", () => {
    expect(mergePhotoNames([], ["Front slope", "Front slope", "Gutter"])).toEqual(["Front slope", "Gutter"]);
  });
});
