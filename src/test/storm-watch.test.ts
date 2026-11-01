import { describe, expect, it } from "vitest";
import { findLeadHits, simulatedHail } from "@/lib/storm-watch";

const lead = { id: "L-1", name: "Test", address: "1 Main St, Plano TX", lat: 33.02, lng: -96.7 };

describe("lead storm monitoring", () => {
  it("flags a lead when hail lands within 10 miles and reports the hail size", () => {
    const hits = findLeadHits([lead], [simulatedHail(lead.lat, lead.lng, 1.75)]);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.report.magnitude).toBe("175");
  });
  it("does not flag a lead when hail is more than 10 miles away", () => {
    expect(findLeadHits([lead], [simulatedHail(lead.lat + 1, lead.lng)])).toHaveLength(0);
  });
  it("skips leads that have no map location yet", () => {
    expect(findLeadHits([{ ...lead, lat: undefined, lng: undefined }], [simulatedHail(lead.lat, lead.lng)])).toHaveLength(0);
  });
});

import { markerFor } from "@/lib/storm-watch";
describe("lead map markers", () => {
  it("shows won leads as in progress and proposals as hot", () => {
    expect(markerFor({ status: "Won" })).toBe("In progress");
    expect(markerFor({ status: "Proposal" })).toBe("Hot");
    expect(markerFor({ status: "New" })).toBe("Cold");
  });
  it("uses the marker the roofer picked over the status", () => {
    expect(markerFor({ status: "New", marker: "Hot" })).toBe("Hot");
  });
});

import { checkAddress, repColorMap, repInitials, repRoster } from "@/lib/storm-watch";

describe("checking any address", () => {
  it("reports the hail size when a checked address sits inside the watch radius", () => {
    const r = checkAddress("1 Main St, Plano TX", { lat: 33.02, lng: -96.7, precision: "address" }, [simulatedHail(33.02, -96.7, 1.75)]);
    expect(r.hit?.report.magnitude).toBe("175");
    expect(r.nearest).toBe(r.hit);
  });
  it("says no hit but names the closest report when hail fell farther away", () => {
    const r = checkAddress("1 Main St, Plano TX", { lat: 33.02, lng: -96.7, precision: "address" }, [simulatedHail(34.02, -96.7)]);
    expect(r.hit).toBeNull();
    expect(r.nearest!.miles).toBeGreaterThan(10);
  });
  it("says so when no hail was reported at all", () => {
    const r = checkAddress("1 Main St, Plano TX", { lat: 33.02, lng: -96.7, precision: "city" }, []);
    expect(r.hit).toBeNull();
    expect(r.nearest).toBeNull();
    expect(r.hailReportsChecked).toBe(0);
  });
});

describe("sales rep colors", () => {
  it("gives the same rep the same color whoever opens the map", () => {
    const a = repColorMap(repRoster([{ rep: "J. Ortiz" }, { rep: "A. Chen" }]));
    const b = repColorMap(repRoster([{ rep: "A. Chen" }, { rep: "J. Ortiz" }]));
    expect(a["J. Ortiz"]).toBe(b["J. Ortiz"]);
  });
  it("gives every rep on the demo team a different color", () => {
    const roster = repRoster(["A. Chen", "D. Price", "J. Ortiz", "S. Patel"].map((rep) => ({ rep })));
    expect(new Set(roster.map((r) => r.color)).size).toBe(4);
  });
  it("puts the rep's initials on their pins", () => {
    expect(repInitials("J. Ortiz")).toBe("JO");
  });
  it("counts how many homes each rep picked", () => {
    const roster = repRoster([{ rep: "J. Ortiz" }, { rep: "J. Ortiz" }, { rep: "A. Chen" }]);
    expect(roster.find((r) => r.rep === "J. Ortiz")!.count).toBe(2);
  });
});
