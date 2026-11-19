import { describe, expect, it } from "vitest";
import { branchMatchesAccount, srsApiBaseName, srsApiUrl, srsAuthenticationSettings, srsAuthenticationUrl, srsClientCredentialsPayload, srsNumericPrice } from "./srs";

describe("SRS/RoofHub client-credentials rules", () => {
  it("requires the SRS-issued client credentials and environment base, not a browser authorize URL", () => {
    expect(srsAuthenticationSettings("sandbox")).toEqual(["SUPPLIER_TOKEN_KEY", "SRS_CLIENT_ID", "SRS_CLIENT_SECRET", "SRS_API_BASE_SANDBOX"]);
    expect(srsAuthenticationSettings("production")).toContain("SRS_API_BASE_PRODUCTION");
    expect(srsAuthenticationSettings("sandbox")).not.toContain("SRS_OAUTH_AUTHORIZE_URL");
    expect(srsApiBaseName("sandbox")).toBe("SRS_API_BASE_SANDBOX");
  });

  it("builds the documented client-credentials request with scope ALL and no browser code or redirect", () => {
    const payload = srsClientCredentialsPayload("test-client", "test-secret");
    expect(payload).toEqual({ client_id: "test-client", client_secret: "test-secret", grant_type: "client_credentials", scope: "ALL" });
    expect(payload).not.toHaveProperty("code");
    expect(payload).not.toHaveProperty("redirect_uri");
    expect(srsAuthenticationUrl("https://services-qa.roofhub.pro")).toBe("https://services-qa.roofhub.pro/authentication/token");
  });

  it("keeps bearer-token API reads on the configured HTTPS SRS origin", () => {
    expect(srsApiUrl("https://services-qa.roofhub.pro", "/branches/v2/activeBranchProducts/ATL").toString()).toBe("https://services-qa.roofhub.pro/branches/v2/activeBranchProducts/ATL");
    expect(() => srsApiUrl("http://services-qa.roofhub.pro", "/products")).toThrow("HTTPS");
    expect(() => srsApiUrl("https://services-qa.roofhub.pro", "https://example.com/steal")).toThrow("configured HTTPS origin");
    expect(() => srsApiUrl("https://user:pass@services-qa.roofhub.pro", "/products")).toThrow("embedded credentials");
  });

  it("fails closed when an SRS branch has no proven relationship to the selected customer", () => {
    expect(branchMatchesAccount("SRS Distribution", "CUST-1", "CUST-1")).toBe(true);
    expect(branchMatchesAccount("SRS Distribution", undefined, "CUST-1")).toBe(false);
    expect(branchMatchesAccount("SRS Distribution", "OTHER", "CUST-1")).toBe(false);
  });

  it("keeps missing or malformed SRS prices unpriced instead of inventing $0", () => {
    expect(srsNumericPrice(null)).toBeNull();
    expect(srsNumericPrice(undefined)).toBeNull();
    expect(srsNumericPrice("")).toBeNull();
    expect(srsNumericPrice("not-a-price")).toBeNull();
    expect(srsNumericPrice(-1)).toBeNull();
    expect(srsNumericPrice("56.17")).toBe(56.17);
    expect(srsNumericPrice(0)).toBe(0);
  });
});
