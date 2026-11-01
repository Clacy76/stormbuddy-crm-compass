import { describe, expect, it } from "vitest";
import { shouldTranslate } from "./translate-rules";

describe("what gets translated", () => {
  it("translates real words", () => expect(shouldTranslate("Schedule inspection")).toBe(true));
  it("skips money and numbers", () => { expect(shouldTranslate("$21,300")).toBe(false); expect(shouldTranslate("56")).toBe(false); });
  it("skips record IDs", () => expect(shouldTranslate("J-2207")).toBe(false));
  it("skips emails and links", () => { expect(shouldTranslate("dana@roof.co")).toBe(false); expect(shouldTranslate("https://buddyscope.co")).toBe(false); });
});
