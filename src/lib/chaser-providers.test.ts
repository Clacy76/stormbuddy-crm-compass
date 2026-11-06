import { describe, expect, it } from "vitest";
import { CHASER_PROVIDERS } from "./chaser-providers";

describe("chaser provider commercial permissions", () => {
  for (const id of ["spotter-network", "severe-studios", "highways-hailstones", "weather-tv"]) {
    it(`does not enable unapproved video or GPS for ${id}`, () => {
      const provider = CHASER_PROVIDERS.find((p) => p.id === id);
      expect(provider?.video).toEqual({ approved: false, embedUrl: null });
      expect(provider?.gps).toEqual({ approved: false, apiUrl: null });
    });
  }
});