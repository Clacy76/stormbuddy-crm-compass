import { describe, expect, it } from "vitest";
import { calibrationError, imageryBytesMatchMime, imageryTraceError, uploadedImageBounds, uploadedPixelToPoint, uploadedPointToPixel, visualSourceSnapshot, type ImagerySelection, type UploadCalibration } from "./roof-imagery";
import type { TraceFacet } from "./roof-trace";

const calibration: UploadCalibration = { metersPerPixel: 0.1, centerLat: 33, centerLng: -96, pixelWidth: 1000, pixelHeight: 800, northUpConfirmed: true };
const facet: TraceFacet = { path: [{ lat: 33, lng: -96 }, { lat: 33, lng: -95.9999 }, { lat: 33.0001, lng: -95.9999 }], pitchDegrees: 26.565, source: "hand-traced", included: true };
const upload: ImagerySelection = { provider: "upload", referenceId: "ref-1", coverageReview: "partial", calibration };
const reference = { id: "ref-1", captureDate: "2025-04-03", scaleDescription: "Unknown screenshot scale", projection: "Screenshot", attribution: "User-provided licensed reference", pixelWidth: 1000, pixelHeight: 800 };

describe("roof imagery source and calibration safeguards", () => {
  it("keeps Google visual provenance separate from numerical Solar provenance", () => {
    const source = visualSourceSnapshot({ provider: "google_maps", coverageReview: "not_reviewed" });
    expect(source.captureDate).toBeNull();
    expect(source.numericalSourceUnchanged).toBe(true);
    expect(source.sourceSwitchEffect).toBe("no_remeasurement_or_accuracy_claim");
    expect(source.projection).toBe("Web Mercator");
  });

  it("rejects visual-only uploads for tracing", () => {
    expect(imageryTraceError({ ...upload, calibration: null }, [facet])).toMatch(/visual-only/);
  });

  it("accepts explicit north-up calibration and keeps its exact scale in provenance", () => {
    expect(imageryTraceError(upload, [facet])).toBeNull();
    const source = visualSourceSnapshot(upload, reference);
    expect(source.calibrationStatus).toBe("user_calibrated");
    expect(source.scale).toContain("0.1 meters/pixel");
    expect(source.captureDate).toBe("2025-04-03");
  });

  it("rejects negative, nonfinite and implausible scales", () => {
    expect(calibrationError({ ...calibration, metersPerPixel: -1 })).toMatch(/greater than 0/);
    expect(calibrationError({ ...calibration, metersPerPixel: Number.NaN })).toMatch(/finite/);
    expect(calibrationError({ ...calibration, metersPerPixel: 1000 })).toMatch(/no more than 100/);
    expect(calibrationError({ ...calibration, metersPerPixel: 0.00001 })).toMatch(/between 1 and 10,000/);
  });

  it("rejects missing north-up confirmation and invalid dimensions", () => {
    expect(calibrationError({ ...calibration, northUpConfirmed: false })).toMatch(/north-up/);
    expect(calibrationError({ ...calibration, pixelWidth: 0 })).toMatch(/dimensions/);
    expect(calibrationError({ ...calibration, pixelHeight: 10.5 })).toMatch(/dimensions/);
  });

  it("rejects facets outside the calibrated image", () => {
    const outside = { ...facet, path: facet.path.map((point) => ({ ...point, lat: 34 })) };
    expect(imageryTraceError(upload, [outside])).toMatch(/inside the calibrated reference/);
  });

  it("fails closed on Google tracing and never imports Google guides into an ortho report", () => {
    expect(imageryTraceError({ provider: "google_maps", coverageReview: "not_reviewed" }, [facet])).toMatch(/disabled pending verified/);
    expect(imageryTraceError({ provider: "google_maps", coverageReview: "not_reviewed" }, [facet], true)).toBeNull();
    const guide = { ...facet, source: "google-seeded" as const, included: false };
    expect(imageryTraceError(upload, [facet, guide])).toMatch(/cannot import Google-seeded/);
  });

  it("round-trips separate ortho image pixels and georeferenced points", () => {
    const point = uploadedPixelToPoint(125, 225, calibration);
    const pixel = uploadedPointToPixel(point, calibration);
    expect(pixel.x).toBeCloseTo(125, 8);
    expect(pixel.y).toBeCloseTo(225, 8);
    expect(uploadedPointToPixel({ lat: 33, lng: -96 }, calibration)).toEqual({ x: 500, y: 400 });
  });

  it("computes bounds from user scale without inventing capture metadata", () => {
    const bounds = uploadedImageBounds(calibration);
    expect(bounds.ne.lat).toBeGreaterThan(33);
    expect(bounds.sw.lat).toBeLessThan(33);
    expect(visualSourceSnapshot({ ...upload, calibration: null }, { ...reference, captureDate: null }).captureDate).toBeNull();
  });

  it("rejects a mismatched upload when creating provenance", () => {
    expect(() => visualSourceSnapshot(upload, { ...reference, id: "other" })).toThrow(/does not match/);
  });

  it("rejects files whose contents do not match the declared image type", () => {
    expect(imageryBytesMatchMime(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0]), "image/png")).toBe(true);
    expect(imageryBytesMatchMime(new Uint8Array([60, 104, 116, 109, 108, 62, 0, 0, 0]), "image/png")).toBe(false);
    expect(imageryBytesMatchMime(new Uint8Array([255, 216, 255, 0]), "image/jpeg")).toBe(true);
    expect(imageryBytesMatchMime(new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]), "image/webp")).toBe(true);
  });

  it("survives saved JSON provenance round trips without changing numerical-source status", () => {
    const saved = JSON.parse(JSON.stringify(visualSourceSnapshot(upload, reference))) as ReturnType<typeof visualSourceSnapshot>;
    expect(saved.calibration).toEqual(calibration);
    expect(saved.numericalSourceUnchanged).toBe(true);
  });
});
