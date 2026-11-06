import { describe, expect, it } from "vitest";
import { canConnectSevereStreaming, SEVERE_STREAMING } from "./severe-streaming";
import { CHASER_PROVIDERS } from "./chaser-providers";

describe("SevereStreaming provider access", () => {
  it("prioritizes Severe Studios without enabling unapproved access", () => {
    expect(CHASER_PROVIDERS[0]?.id).toBe("severe-studios");
    expect(SEVERE_STREAMING.priority).toBe(true);
    expect(canConnectSevereStreaming()).toBe(false);
  });
  it("does not fabricate endpoint, credentials or embed configuration", () => {
    expect(SEVERE_STREAMING.apiBaseUrl).toBeNull();
    expect(SEVERE_STREAMING.authMethod).toBeNull();
    expect(SEVERE_STREAMING.credentialNames).toBeNull();
    expect(SEVERE_STREAMING.approvedEmbedUrl).toBeNull();
    expect(SEVERE_STREAMING.licensed).toBe(false);
  });
});