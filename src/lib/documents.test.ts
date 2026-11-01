import { describe, expect, it } from "vitest";
import { fillTemplate, docStatusLabel } from "./documents";

describe("documents", () => {
  it("fills placeholders and marks missing ones", () => {
    expect(fillTemplate("{{customer}} at {{address}}", { customer: "Maria" })).toBe("Maria at [address]");
  });
  it("labels sent documents as awaiting signature", () => {
    expect(docStatusLabel("sent")).toBe("Awaiting signature");
  });
});
