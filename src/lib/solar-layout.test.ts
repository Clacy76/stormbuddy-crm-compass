import { describe, expect, it } from "vitest";
import { panelCorners, solarLayout } from "./solar-layout";

describe("solar layout (Buddy Scope parity)", () => {
  it("has no layout for older reports that saved only yields", () => {
    expect(solarLayout({ kwh: [400, 390] })).toBeNull();
    expect(solarLayout(null)).toBeNull();
  });
  it("a south-facing portrait panel is 1.879 m tall and 1.045 m wide", () => {
    const c = panelCorners({ lat: 32.667, lng: -96.84, portrait: true, azimuth: 180, kwh: 400, segment: 0 }, 1.879, 1.045);
    const dLatM = Math.abs(c[0]!.lat - c[1]!.lat) * 111320 + Math.abs(c[0]!.lat - c[2]!.lat) * 111320;
    expect(Math.abs(c[0]!.lat - c[2]!.lat) * 111320).toBeCloseTo(1.879, 3);
    const mLng = 111320 * Math.cos((32.667 * Math.PI) / 180);
    expect(Math.abs(c[0]!.lng - c[2]!.lng) * mLng).toBeCloseTo(1.045, 3);
    expect(dLatM).toBeGreaterThan(0);
  });
});
