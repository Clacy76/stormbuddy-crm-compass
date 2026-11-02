import { describe, expect, it } from "vitest";
import {
  addressPartsOf,
  composeAddress,
  normalizeState,
  propertyTypeLabel,
  splitAddress,
  US_STATES,
} from "./lead-address";

describe("normalizeState", () => {
  it("turns a typed state name into its code", () => {
    expect(normalizeState("texas")).toBe("TX");
    expect(normalizeState(" District of Columbia ")).toBe("DC");
  });

  it("keeps a code and ignores punctuation", () => {
    expect(normalizeState("tx")).toBe("TX");
    expect(normalizeState("Tx.")).toBe("TX");
    expect(normalizeState("")).toBe("");
  });
});

describe("composeAddress", () => {
  it("joins street, city, state and ZIP the way every screen reads it", () => {
    expect(composeAddress({ street: "123 Main St", city: "Dallas", state: "TX", zip: "75201" }))
      .toBe("123 Main St, Dallas TX 75201");
  });

  it("skips blank parts instead of leaving dangling commas", () => {
    expect(composeAddress({ street: "123 Main St", city: "Dallas", state: "TX", zip: "" }))
      .toBe("123 Main St, Dallas TX");
    expect(composeAddress({ street: "123 Main St", city: "", state: "", zip: "" }))
      .toBe("123 Main St");
    expect(composeAddress({ street: "", city: "", state: "", zip: "" })).toBe("");
  });

  it("normalises a state typed as a name", () => {
    expect(composeAddress({ street: "5 Elm", city: "Austin", state: "Texas", zip: "78701" }))
      .toBe("5 Elm, Austin TX 78701");
  });
});

describe("splitAddress", () => {
  it("reads back what composeAddress wrote", () => {
    const parts = splitAddress("123 Main St, Dallas TX 75201");
    expect(parts).toEqual({ street: "123 Main St", city: "Dallas", state: "TX", zip: "75201" });
  });

  it("handles demo-style addresses with no ZIP", () => {
    expect(splitAddress("418 Cedar Ridge Dr, Plano TX")).toEqual({ street: "418 Cedar Ridge Dr", city: "Plano", state: "TX", zip: "" });
  });

  it("keeps a multi-word city", () => {
    expect(splitAddress("9 Oak Ave, San Antonio TX 78205").city).toBe("San Antonio");
  });

  it("falls back to the whole string when nothing matches", () => {
    expect(splitAddress("Lot 14, off FM 2072").street).toBe("Lot 14, off FM 2072");
  });
});

describe("addressPartsOf", () => {
  it("prefers stored parts over guessing from the string", () => {
    expect(addressPartsOf({ address: "123 Main St, Dallas TX 75201", city: "Dallas", state: "TX", zip: "75201" }))
      .toEqual({ street: "123 Main St", city: "Dallas", state: "TX", zip: "75201" });
  });

  it("falls back to the address string for older leads", () => {
    expect(addressPartsOf({ address: "77 Larkspur Ln, Frisco TX" }))
      .toEqual({ street: "77 Larkspur Ln", city: "Frisco", state: "TX", zip: "" });
  });
});

describe("propertyTypeLabel", () => {
  it("names the two property types and flags a missing one", () => {
    expect(propertyTypeLabel("Residential")).toBe("Residential");
    expect(propertyTypeLabel("Commercial")).toBe("Commercial");
    expect(propertyTypeLabel(undefined)).toBe("Not set");
  });

  it("offers Texas in the picker", () => {
    expect(US_STATES.map((s) => s.code)).toContain("TX");
  });
});
