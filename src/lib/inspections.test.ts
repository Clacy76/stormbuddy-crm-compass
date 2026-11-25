import { describe, expect, it } from "vitest";
import { inspectionsForLead, withInspectionLead } from "./inspections";

const draft = { leadId: "old", customer: "Stale name", address: "Stale address" };

describe("inspection lead identity", () => {
  it("uses the exact authorized lead ID and refreshes client/property snapshots", () => {
    expect(withInspectionLead(draft, { id: "lead-b", name: "Same Name", address: "200 Correct Way" })).toEqual({
      leadId: "lead-b", customer: "Same Name", address: "200 Correct Way",
    });
  });

  it("never joins inspections by a same-name customer", () => {
    const reports = [
      { id: "inspection-a", leadId: "lead-a", customer: "Same Name" },
      { id: "inspection-b", leadId: "lead-b", customer: "Same Name" },
    ];
    expect(inspectionsForLead(reports, "lead-b").map((report) => report.id)).toEqual(["inspection-b"]);
    expect(inspectionsForLead(reports, "missing")).toEqual([]);
    expect(inspectionsForLead(reports, "")).toEqual([]);
  });
});
