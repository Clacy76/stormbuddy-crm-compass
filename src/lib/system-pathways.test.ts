import { describe, expect, it } from "vitest";
import { configurationFromMissing, connectionFromRows, historicalTest, latestTimestamp, safeDiagnosticError } from "./system-pathways";

describe("system pathway diagnostic states", () => {
  it("keeps missing setup distinct from a configured provider", () => {
    expect(configurationFromMissing([])).toBe("configured");
    expect(configurationFromMissing(["ZOOM_CLIENT_ID"])).toBe("partial");
    expect(configurationFromMissing(["ZOOM_CLIENT_ID", "ZOOM_CLIENT_SECRET"])).toBe("partial");
  });

  it("does not turn a failed connection query into disconnected", () => {
    expect(connectionFromRows(true, [])).toBe("unknown");
    expect(connectionFromRows(false, [])).toBe("disconnected");
    expect(connectionFromRows(false, [{}], true)).toBe("attention");
  });

  it("uses only real evidence timestamps for historical provider checks", () => {
    expect(historicalTest(null, "unused").providerTest).toBe("not-tested");
    expect(historicalTest("2026-11-19T15:00:00Z", "Profile verified at connect")).toEqual({
      providerTest: "historical",
      testedAt: "2026-11-19T15:00:00Z",
      testDetail: "Profile verified at connect",
    });
    expect(latestTimestamp([null, "2026-11-18T00:00:00Z", "2026-11-19T00:00:00Z"])).toBe("2026-11-19T00:00:00Z");
  });

  it("redacts credentials and OAuth query values from safe provider errors", () => {
    expect(safeDiagnosticError("Bearer abc.def https://example.test?code=secret&client_secret=also-secret")).toBe("Bearer [redacted] https://example.test?code=[redacted]&client_secret=[redacted]");
    expect(safeDiagnosticError("  ")).toBeNull();
  });
});
