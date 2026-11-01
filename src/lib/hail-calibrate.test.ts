import { describe, expect, it } from "vitest";
import { calibratedBands, calibratedSize } from "./hail-calibrate";

const at = (lat: number, lng: number, inches: number) => ({ lat, lng, inches });
/** A 9x9 km hail path of one size centred on a point. */
const blob = (lat: number, lng: number, inches: number) => {
  const out = [];
  const la = Math.floor(lat * 100) / 100 + 0.005, lo = Math.floor(lng * 100) / 100 + 0.005;
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) out.push(at(la + i * 0.01, lo + j * 0.01, inches));
  return out;
};

describe("calibrated hail sizes", () => {
  it("shows smoothed hail from 0.3\" up as at least 0.50\" and rounds down to standard sizes", () => {
    expect(calibratedSize(0.29)).toBeNull();
    expect(calibratedSize(0.3)).toBe(0.5);
    expect(calibratedSize(0.8)).toBe(0.75);
    expect(calibratedSize(1.6)).toBe(1.5);
  });
  it("scales a wide 1.5\" path over the home to 1.00\"-1.25\" at home", () => {
    const [home] = calibratedBands(blob(33.1, -96.73, 1.5), 33.1, -96.73);
    expect(home).toBe(1);
  });
  it("ignores a single noisy radar cell", () => {
    expect(calibratedBands([at(33.105, -96.735, 3)], 33.1, -96.73)).toEqual([null, null, null, null]);
  });
  it("puts a hail path 7 miles away only in the 10-mile column", () => {
    const b = calibratedBands(blob(33.1 + 7 / 69, -96.73, 1.5), 33.1, -96.73);
    expect(b[0]).toBeNull(); expect(b[2]).toBeNull(); expect(b[3]).toBe(1);
  });
});
