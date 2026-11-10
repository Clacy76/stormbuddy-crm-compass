import { describe, expect, it } from "vitest";
import { formatReportDateTime, type StormReport } from "./noaa";

const duvalReport: StormReport = {
  kind: "hail", time: "1415", magnitude: "175", location: "1 W Benavides",
  county: "Duval", state: "TX", lat: 27.6, lng: -98.42, comments: "(CRP)",
  observedAt: "2026-11-10T14:15:00.000Z",
};

describe("NOAA report observation time", () => {
  it("shows the actual date and UTC time of the Duval County hail report", () => {
    expect(formatReportDateTime(duvalReport)).toBe("Nov 10, 2026 · 14:15 UTC");
  });

  it("keeps rolling radar windows distinct from dated ground reports", () => {
    expect(formatReportDateTime({ ...duvalReport, observedAt: null, time: "Radar, last 24h" })).toBe("Radar, last 24h");
  });
});
