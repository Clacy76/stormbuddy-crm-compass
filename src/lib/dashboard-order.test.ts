import { describe, it, expect } from "vitest";
import { applyOrder, expandBlocks, moveUnit } from "./dashboard-layout";
describe("dashboard widget order", () => {
  const units = expandBlocks(["kpis", "map", "schedule"]);
  it("splits the schedule row into three movable panels", () => expect(units).toEqual(["kpis", "map", "appointments", "tasks", "activity"]));
  it("moves recent activity to the top", () => expect(moveUnit(units, 4, 0)).toEqual(["activity", "kpis", "map", "appointments", "tasks"]));
  it("keeps saved order, drops unknown, appends new widgets", () => expect(applyOrder(units, ["activity", "bogus", "map"])).toEqual(["activity", "map", "kpis", "appointments", "tasks"]));
  it("uses default order with nothing saved", () => expect(applyOrder(units, null)).toEqual(units));
});
