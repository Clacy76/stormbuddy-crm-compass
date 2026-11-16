import { describe, expect, it } from "vitest";
import { estimateDailyTargets, identityMatches, onLocalDate, scorecardTarget, type ActivityTargetBasis } from "./plan-scorecard";

const empty: ActivityTargetBasis = { doors: 0, leads: 0, followups: 0, neighborhoods: 0, activeDays: 0, from: "2026-10-18", to: "2026-11-16", visibility: "test" };

describe("Plan activity scorecard rules", () => {
  it("uses local-day timestamps rather than UTC assumptions", () => {
    expect(onLocalDate("2026-11-17T02:00:00Z", "2026-11-16", "America/Chicago")).toBe(true);
    expect(onLocalDate("2026-11-17T02:00:00Z", "2026-11-16", "UTC")).toBe(false);
    expect(onLocalDate(undefined, "2026-11-16", "UTC")).toBe(false);
  });
  it("matches task assignees by display name or email without matching everyone", () => {
    expect(identityMatches("Curtis Lacy", ["Curtis Lacy", "clacy@tothpros.com"])).toBe(true);
    expect(identityMatches("clacy@tothpros.com", ["Curtis Lacy", "clacy@tothpros.com"])).toBe(true);
    expect(identityMatches("Another Rep", ["Curtis Lacy", "clacy@tothpros.com"])).toBe(false);
    expect(identityMatches("Anyone", [undefined, ""])).toBe(false);
  });
  it("uses stored person-day averages without inventing a conversion fact", () => {
    const goals = estimateDailyTargets({ ...empty, doors: 100, leads: 10, followups: 8, neighborhoods: 6, activeDays: 2 });
    expect(goals).toMatchObject({ daily_doors: 50, daily_leads: 5, daily_followups: 4, daily_territories: 3, weekly_leads: 25, basis: "stored_metrics" });
    expect(goals.basis_note).toContain("Historical averages, not forecasts");
  });
  it("labels zero-history targets as editable assumptions", () => {
    const goals = estimateDailyTargets(empty);
    expect(goals.basis).toBe("editable_assumptions");
    expect(goals.daily_doors).toBe(0);
    expect(goals.basis_note).toContain("not forecasts or conversion facts");
  });
  it("does not treat acknowledgement or a zero target as proof of achievement", () => {
    expect(scorecardTarget(0, 0)).toEqual({ actual: 0, target: 0, met: false });
    expect(scorecardTarget(5, 5).met).toBe(true);
  });
});
