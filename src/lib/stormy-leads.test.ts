import { describe, expect, it } from "vitest";
import { findDuplicateLead, hailInWindow, matchLeads } from "./stormy-leads";

const leads = [
  { id: "a", name: "John Smith", address: "123 Main St, Dallas TX", phone: "(214) 555-0101" },
  { id: "b", name: "Johnny Smithers", address: "9 Oak Ln, Plano TX" },
  { id: "c", name: "Maria Delgado", address: "418 Cedar Ridge Dr, Plano TX" },
];

describe("Stormy lead lookup", () => {
  it("finds by exact name first", () => expect(matchLeads(leads, "John Smith")[0]?.id).toBe("a"));
  it("finds by street address with a different suffix", () => expect(matchLeads(leads, "123 Main Street")[0]?.id).toBe("a"));
  it("finds by phone digits", () => expect(matchLeads(leads, "214-555-0101")[0]?.id).toBe("a"));
  it("returns nothing for an unknown person", () => expect(matchLeads(leads, "Zed Quinn")).toEqual([]));
  it("flags a duplicate at the same street", () => expect(findDuplicateLead(leads, "J Smith", "123 Main Street, Dallas TX")?.id).toBe("a"));
  it("no duplicate at a new street", () => expect(findDuplicateLead(leads, "John Smith", "500 Elm St, Dallas TX")).toBeUndefined());
  it("filters hail days by date window", () => {
    const days = [{ day: "2026-05-01", bands: [1.25, 1.5, 2, 2] }, { day: "2026-08-10", bands: [null, null, 1, 1] }, { day: "2026-09-01", bands: [null, null, null, null] }];
    expect(hailInWindow(days, "2026-06-01").map((d) => d.day)).toEqual(["2026-08-10"]);
    expect(hailInWindow(days)[1]).toMatchObject({ day: "2026-05-01", atHomeInches: 1.25 });
  });
});
