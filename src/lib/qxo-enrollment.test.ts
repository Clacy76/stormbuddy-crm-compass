import { describe, expect, it } from "vitest";
import { emailMatchesExactDomain, normalizeCorporateEmail, normalizeExactDomain, safeQxoRedirect } from "./qxo-enrollment";

describe("QXO exact-domain enrollment", () => {
  it("accepts the exact approved domain case-insensitively", () => {
    expect(emailMatchesExactDomain(" Nathan.Heinz@QXO.com ", "qxo.com")).toBe(true);
  });
  it("rejects personal, subdomain, suffix, prefix and lookalike domains", () => {
    for (const email of ["nathan@gmail.com", "nathan@mail.qxo.com", "nathan@qxo.com.evil.test", "nathan@notqxo.com", "nathan@qx0.com"]) {
      expect(emailMatchesExactDomain(email, "qxo.com")).toBe(false);
    }
  });
  it("rejects wildcard, URL and malformed domain approvals", () => {
    for (const domain of ["*.qxo.com", "https://qxo.com", "@qxo.com", ".qxo.com", "qxo..com", "qxo.com."]) {
      expect(normalizeExactDomain(domain)).toBeNull();
    }
  });
  it("normalizes a valid corporate email and rejects multiple @ signs", () => {
    expect(normalizeCorporateEmail(" Rep@QXO.COM ")).toEqual({ email: "rep@qxo.com", domain: "qxo.com" });
    expect(normalizeCorporateEmail("a@b@qxo.com")).toBeNull();
  });
  it("only returns to first-party application addresses", () => {
    expect(safeQxoRedirect("http://localhost:8080")).toBe("http://localhost:8080/qxo-demo");
    expect(safeQxoRedirect("https://newlook.stormbuddy.co")).toBe("https://newlook.stormbuddy.co/qxo-demo");
    expect(safeQxoRedirect("https://evil.example")).toBe("https://newlook.stormbuddy.co/qxo-demo");
  });
});
