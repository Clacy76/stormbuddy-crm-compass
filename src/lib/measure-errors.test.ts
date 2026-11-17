import { describe, expect, it } from "vitest";
import { measurementProviderError } from "./measure-errors";

describe("measurement provider errors", () => {
  it("identifies server-key API restrictions", () => {
    const body = JSON.stringify({ error: { details: [{ reason: "API_KEY_SERVICE_BLOCKED" }] } });
    expect(measurementProviderError("Roof data request", 403, body)).toContain("Enable the required Geocoding/Solar API");
  });
  it("makes quota failures actionable without echoing provider bodies", () => {
    const message = measurementProviderError("Roof data request", 429, "private-provider-detail");
    expect(message).toContain("429");
    expect(message).toContain("quota or rate limit");
    expect(message).not.toContain("private-provider-detail");
  });
  it("states that a rejected request saved no measurement", () => {
    expect(measurementProviderError("Address lookup", 400, "{}")).toContain("no measurement was saved");
  });
});
