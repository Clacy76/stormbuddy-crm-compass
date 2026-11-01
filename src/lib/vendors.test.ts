import { describe, expect, it } from "vitest";
import { parseMarketplaceVendor, vendorRowFromMarketplace } from "./vendors";

describe("Trade Connect handoff", () => {
  it("rejects messages without a source, id and name", () => {
    expect(parseMarketplaceVendor({ source: "partner", name: "X" })).toBeNull();
    expect(parseMarketplaceVendor("hi")).toBeNull();
  });
  it("drops non-web links so a profile can't inject script URLs", () => {
    expect(parseMarketplaceVendor({ source: "partner", source_id: "1", name: "Fence Co", website: "javascript:alert(1)" })?.website).toBe("");
  });
  it("keeps contractor-private fields out of a new marketplace vendor", () => {
    const m = parseMarketplaceVendor({ source: "google", source_id: "abc", name: "Fence Co", category: "Fencing" })!;
    const row = vendorRowFromMarketplace(m, "c1", "u1");
    expect(row.source).toBe("tc-google");
    expect(row).not.toHaveProperty("notes");
    expect(row).not.toHaveProperty("credentials_verified");
  });
});
