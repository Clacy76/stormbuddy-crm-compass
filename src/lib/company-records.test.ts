import { describe, expect, it } from "vitest";
import { companyRecordSeed } from "./company-records";

describe("company record seeds", () => {
  it("keeps fictional records only in explicitly isolated sandboxes", () => {
    const sample = [{ id: "SAMPLE-1" }];
    expect(companyRecordSeed(true, sample, [])).toBe(sample);
    expect(companyRecordSeed(false, sample, [])).toEqual([]);
  });

  it("uses the same non-sample settings in both company types", () => {
    const defaults = { warn: 80, critical: 95 };
    expect(companyRecordSeed(false, defaults)).toBe(defaults);
    expect(companyRecordSeed(true, defaults)).toBe(defaults);
  });
});
