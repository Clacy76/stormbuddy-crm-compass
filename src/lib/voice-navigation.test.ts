import { beforeEach, describe, expect, it } from "vitest";
import { clearVoiceNavigation, consumeVoiceNavigation, currentVoiceNavigationPreview, previewVoiceNavigation } from "./voice-navigation";

const preview = { token: crypto.randomUUID(), destination: "1 Synthetic Way", customer: "Fixture", google: "https://www.google.com/maps/dir/?api=1&destination=1%2C2", waze: "https://waze.com/ul?ll=1%2C2&navigate=yes" };

describe("voice navigation confirmation", () => {
  beforeEach(clearVoiceNavigation);
  it("requires the current preview token", () => {
    previewVoiceNavigation(preview);
    expect(consumeVoiceNavigation("wrong", "google")).toBeNull();
    expect(currentVoiceNavigationPreview()?.destination).toBe("1 Synthetic Way");
  });
  it("opens only once after confirmation", () => {
    previewVoiceNavigation(preview);
    expect(consumeVoiceNavigation(preview.token, "waze")?.url).toBe(preview.waze);
    expect(consumeVoiceNavigation(preview.token, "waze")).toBeNull();
  });
});
