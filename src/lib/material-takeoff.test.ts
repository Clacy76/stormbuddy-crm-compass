import { describe, expect, it } from "vitest";
import { bundlesForSquares } from "./material-takeoff";
describe("bundlesForSquares", () => {
  it("3 bundles per square, rounded up", () => expect(bundlesForSquares(59.667)).toBe(180));
  it("exact squares", () => expect(bundlesForSquares(20)).toBe(60));
  it("no measurement means nothing", () => expect(bundlesForSquares(0)).toBe(0));
});
