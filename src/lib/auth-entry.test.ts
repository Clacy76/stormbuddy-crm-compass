import { describe, expect, it } from "vitest";
import { emailMagicLinkRequest, safeAuthDestination } from "./auth-entry";

describe("email-only CRM entry", () => {
  it("keeps invitation and sandbox destinations on this origin", () => {
    expect(safeAuthDestination("/team-invite/ABC")).toBe("/team-invite/ABC");
    expect(safeAuthDestination("https://evil.test/dashboard")).toBe("/dashboard");
    expect(safeAuthDestination("//evil.test/dashboard")).toBe("/dashboard");
    const request = emailMagicLinkRequest(" Person@Example.com ", "https://newlook.stormbuddy.co", "/team-invite/ABC");
    expect(request.email).toBe("Person@Example.com");
    expect(request.options.shouldCreateUser).toBe(true);
    expect(request.options.emailRedirectTo).toBe("https://newlook.stormbuddy.co/auth?redirect=%2Fteam-invite%2FABC");
  });

  it("rejects malformed email before requesting a link", () => {
    expect(() => emailMagicLinkRequest("not-an-email", "https://newlook.stormbuddy.co", "/dashboard")).toThrow("Enter a valid email address.");
  });
});
