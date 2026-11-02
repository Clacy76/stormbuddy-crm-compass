import { describe, expect, it } from "vitest";
import { addMonths, knockZones } from "./knock-zones";

const cell = (lat: number, lng: number, inches: number) => ({ lat, lng, inches });

describe("knock zones", () => {
  it("deadline is the storm date plus the claim window", () => {
    expect(addMonths("2026-01-15", 12)).toBe("2027-01-15");
  });

  it("shows a storm 9 months old when the window is 12 months and the warning is 4 months", () => {
    const z = knockZones([{ day: "2026-02-01", cells: [cell(33, -97, 1.5)] }], "2026-11-01", 12, 120);
    expect(z).toHaveLength(1);
    expect(z[0]!.daysLeft).toBe(92);
  });

  it("hides storms whose deadline already passed or is still far off", () => {
    const days = [{ day: "2025-10-01", cells: [cell(33, -97, 2)] }, { day: "2026-09-01", cells: [cell(33, -97, 2)] }];
    expect(knockZones(days, "2026-11-01", 12, 120)).toHaveLength(0);
  });

  it("ignores hail smaller than 1 inch", () => {
    expect(knockZones([{ day: "2026-02-01", cells: [cell(33, -97, 0.75)] }], "2026-11-01", 12, 120)).toHaveLength(0);
  });

  it("lists the soonest deadline first", () => {
    const z = knockZones([{ day: "2026-03-01", cells: [cell(33, -97, 3)] }, { day: "2026-01-10", cells: [cell(33, -97, 1)] }], "2026-11-01", 12, 120);
    expect(z.map((x) => x.day)).toEqual(["2026-01-10", "2026-03-01"]);
  });
});
