import { describe, it, expect } from "vitest";
import { normalizeStyle } from "./appearance";
describe("style preference", () => {
  it("keeps Modern when nothing is saved", () => expect(normalizeStyle(null)).toBe("modern"));
  it("keeps Modern for unknown values", () => expect(normalizeStyle("retro")).toBe("modern"));
  it("uses Workbench only when chosen", () => expect(normalizeStyle("workbench")).toBe("workbench"));
});
