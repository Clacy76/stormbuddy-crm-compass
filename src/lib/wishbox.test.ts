import { describe, expect, it } from "vitest";
import { STATUS_LABEL, boardTextProblem, screenshotError, wishSchema } from "./wishbox";

describe("wishbox", () => {
  it("has the six requested statuses", () => {
    expect(Object.values(STATUS_LABEL)).toEqual(["Received", "Reviewing", "Planned", "Building", "Released", "Not Planned"]);
  });
  it("requires a title and problem", () => {
    expect(wishSchema.safeParse({ title: "", problem: "x" }).success).toBe(false);
    expect(wishSchema.safeParse({ title: "Bulk SMS", problem: "Too slow" }).success).toBe(true);
  });
  it("rejects screenshots over 5 MB or non-images", () => {
    expect(screenshotError({ size: 6 * 1024 * 1024, type: "image/png" })).not.toBeNull();
    expect(screenshotError({ size: 100, type: "application/pdf" })).not.toBeNull();
    expect(screenshotError({ size: 100, type: "image/png" })).toBeNull();
  });
  it("blocks customer contact details on the shared board", () => {
    expect(boardTextProblem("call jane@acme.com")).not.toBeNull();
    expect(boardTextProblem("customer at 214-555-1212")).not.toBeNull();
    expect(boardTextProblem("roof at 1715 Anchorage Drive")).not.toBeNull();
    expect(boardTextProblem("Faster proposal templates")).toBeNull();
  });
});
