import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GOOGLE_MAP_AUTH_MESSAGE, googleMapsHostMessage, loadRoofGoogleMaps, resetRoofGoogleMapsLoaderForTests } from "./google-maps-loader";

const w = () => window as Window & { google?: { maps: object }; __roofTraceInit?: () => void; gm_authFailure?: () => void };

describe("roof Google Maps loader", () => {
  beforeEach(() => {
    resetRoofGoogleMapsLoaderForTests();
    delete w().google;
    delete w().__roofTraceInit;
    delete w().gm_authFailure;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetRoofGoogleMapsLoaderForTests();
  });

  it("loads asynchronously with a callback and tracking channel", async () => {
    const pending = loadRoofGoogleMaps("browser-key", "tracking-channel");
    const script = document.querySelector<HTMLScriptElement>("script[data-roof-maps-loader]")!;
    expect(script.src).toContain("loading=async");
    expect(script.src).toContain("callback=__roofTraceInit");
    expect(script.src).toContain("channel=tracking-channel");
    expect(script.referrerPolicy).toBe("strict-origin-when-cross-origin");
    w().google = { maps: {} };
    w().__roofTraceInit!();
    await expect(pending).resolves.toEqual({ maps: {} });
  });

  it("allows a new attempt after a network failure", async () => {
    const first = loadRoofGoogleMaps("browser-key", undefined);
    const rejection = expect(first).rejects.toThrow(/could not be reached/);
    document.querySelector<HTMLScriptElement>("script[data-roof-maps-loader]")!.onerror!(new Event("error"));
    await rejection;
    const second = loadRoofGoogleMaps("browser-key", undefined);
    w().google = { maps: {} };
    w().__roofTraceInit!();
    await expect(second).resolves.toBeDefined();
  });

  it("times out a callback that never arrives and permits retry", async () => {
    const first = loadRoofGoogleMaps("browser-key", undefined, 100);
    const rejection = expect(first).rejects.toThrow(/did not finish/);
    await vi.advanceTimersByTimeAsync(101);
    await rejection;
    expect(loadRoofGoogleMaps("browser-key", undefined)).not.toBe(first);
  });

  it("does not automatically retry authorization failures", async () => {
    const first = loadRoofGoogleMaps("browser-key", undefined);
    const rejection = expect(first).rejects.toThrow(GOOGLE_MAP_AUTH_MESSAGE);
    w().gm_authFailure!();
    await rejection;
    await expect(loadRoofGoogleMaps("browser-key", undefined)).rejects.toThrow(GOOGLE_MAP_AUTH_MESSAGE);
    expect(document.querySelectorAll("script[data-roof-maps-loader]")).toHaveLength(0);
  });

  it("keeps handling authorization failures after library initialization", async () => {
    const pending = loadRoofGoogleMaps("browser-key", undefined);
    w().google = { maps: {} };
    w().__roofTraceInit!();
    await expect(pending).resolves.toBeDefined();
    w().gm_authFailure!();
    await expect(loadRoofGoogleMaps("browser-key", undefined)).rejects.toThrow(GOOGLE_MAP_AUTH_MESSAGE);
  });

  it("lets Google evaluate customer-owned keys on the custom domain instead of permanently blocking the hostname", () => {
    expect(googleMapsHostMessage("newlook.stormbuddy.co")).toBeNull();
    expect(googleMapsHostMessage("id-preview--example.lovable.app")).toBeNull();
  });
});
