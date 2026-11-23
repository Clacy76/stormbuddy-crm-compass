import { describe, expect, it } from "vitest";
import { googleSatelliteEmbedUrl, googleStreetViewUrl, validGooglePropertyPoint } from "./google-property-imagery";

const point = { lat: 32.9390085, lng: -96.4337735 };

describe("Google property picture configuration", () => {
  it("centers the keyless satellite picture on the exact property without geometry overlays", () => {
    const source = googleSatelliteEmbedUrl(point);
    expect(source).not.toBeNull();
    const url = new URL(source!);
    expect(url.origin).toBe("https://maps.google.com");
    expect(url.pathname).toBe("/maps");
    expect(url.searchParams.get("q")).toBe("32.9390085,-96.4337735");
    expect(url.searchParams.get("z")).toBe("20");
    expect(url.searchParams.get("t")).toBe("k");
    expect(url.searchParams.get("output")).toBe("embed");
    expect(url.searchParams.has("key")).toBe(false);
    expect(url.searchParams.has("markers")).toBe(false);
    expect(url.searchParams.has("path")).toBe(false);
    expect(url.searchParams.has("overlay")).toBe(false);
  });

  it("opens Street View at the same coordinates without embedding a substitute map", () => {
    const source = googleStreetViewUrl(point);
    expect(source).not.toBeNull();
    const url = new URL(source!);
    expect(url.origin).toBe("https://www.google.com");
    expect(url.searchParams.get("api")).toBe("1");
    expect(url.searchParams.get("map_action")).toBe("pano");
    expect(url.searchParams.get("viewpoint")).toBe("32.9390085,-96.4337735");
    expect(url.searchParams.has("output")).toBe(false);
  });

  it("rejects invalid property coordinates before creating a Google picture URL", () => {
    expect(validGooglePropertyPoint({ lat: Number.NaN, lng: point.lng })).toBe(false);
    expect(validGooglePropertyPoint({ lat: 90, lng: point.lng })).toBe(false);
    expect(googleSatelliteEmbedUrl({ lat: point.lat, lng: 181 })).toBeNull();
    expect(googleStreetViewUrl({ lat: point.lat, lng: 181 })).toBeNull();
  });
});
