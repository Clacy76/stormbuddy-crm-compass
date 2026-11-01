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
