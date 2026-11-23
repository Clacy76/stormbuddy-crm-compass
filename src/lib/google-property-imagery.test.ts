import { describe, expect, it } from "vitest";
import { GOOGLE_PROPERTY_WIDE_ZOOM, googleSatelliteEmbedUrl, googleSatelliteMapOptions, googleStreetViewUrl, measurementDisplayCenter, validGooglePropertyPoint } from "./google-property-imagery";

const point = { lat: 32.9390085, lng: -96.4337735 };

describe("Google property picture configuration", () => {
  it("centers supported Maps JavaScript satellite imagery on the exact property without geometry overlays", () => {
    const options = googleSatelliteMapOptions(point);
    expect(options).toMatchObject({
      center: point,
      zoom: 20,
      mapTypeId: "satellite",
      clickableIcons: false,
      zoomControl: true,
      fullscreenControl: true,
      streetViewControl: false,
      internalUsageAttributionIds: ["gmp_git_agentskills_v1"],
    });
    expect(options).not.toHaveProperty("mapId");
    expect(options).not.toHaveProperty("markers");
    expect(options).not.toHaveProperty("path");
    expect(options).not.toHaveProperty("overlay");
    expect(googleSatelliteMapOptions(point, GOOGLE_PROPERTY_WIDE_ZOOM)?.zoom).toBe(18);
  });

  it("uses the saved building center for Solar geometry and imagery instead of the distant geocoder point", () => {
    const building = { lat: 32.9374765, lng: -96.4341811 };
    expect(measurementDisplayCenter(point, building)).toEqual(building);
    expect(measurementDisplayCenter(point, building, false)).toEqual(point);
    expect(measurementDisplayCenter(point, null)).toEqual(point);
    expect(measurementDisplayCenter(null, null)).toBeNull();
  });

  it("retains the existing lead-pin keyless picture URL without changing that separate feature", () => {
    const source = googleSatelliteEmbedUrl(point);
    expect(source).not.toBeNull();
    const url = new URL(source!);
    expect(url.origin).toBe("https://maps.google.com");
    expect(url.searchParams.get("q")).toBe("32.9390085,-96.4337735");
    expect(url.searchParams.get("z")).toBe("20");
    expect(url.searchParams.get("t")).toBe("k");
    expect(url.searchParams.get("output")).toBe("embed");
    expect(url.searchParams.has("key")).toBe(false);
    expect(url.searchParams.has("path")).toBe(false);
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

  it("rejects invalid property coordinates before creating a Google picture configuration", () => {
    expect(validGooglePropertyPoint({ lat: Number.NaN, lng: point.lng })).toBe(false);
    expect(validGooglePropertyPoint({ lat: 90, lng: point.lng })).toBe(false);
    expect(googleSatelliteMapOptions({ lat: point.lat, lng: 181 })).toBeNull();
    expect(googleSatelliteEmbedUrl({ lat: point.lat, lng: 181 })).toBeNull();
    expect(googleStreetViewUrl({ lat: point.lat, lng: 181 })).toBeNull();
  });
});
