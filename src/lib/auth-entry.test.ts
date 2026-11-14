import { describe, expect, it } from "vitest";
import { authorizedInviteDestination, emailMagicLinkRequest, passwordRecoveryRequest, safeAuthDestination } from "./auth-entry";

describe("existing-account CRM entry", () => {
  it("never creates an arbitrary account from the main sign-in page", () => {
    const request = emailMagicLinkRequest(" Person@Example.com ", "https://newlook.stormbuddy.co", "/dashboard");
    expect(request.email).toBe("person@example.com");
    expect(request.options.shouldCreateUser).toBe(false);
    expect(request.options.emailRedirectTo).toBe("https://newlook.stormbuddy.co/auth?redirect=%2Fdashboard");
  });

  it("keeps sign-in and invitation destinations on this origin", () => {
    expect(safeAuthDestination("/team-invite/ABC")).toBe("/team-invite/ABC");
    expect(safeAuthDestination("https://evil.test/dashboard")).toBe("/dashboard");
    expect(safeAuthDestination("//evil.test/dashboard")).toBe("/dashboard");
    const token = "A".repeat(64);
    expect(authorizedInviteDestination(`/team-invite/${token}`)).toEqual({ kind: "team", token });
    expect(authorizedInviteDestination(`/admin-invite/${token.toLowerCase()}`)).toEqual({ kind: "platform", token: token.toLowerCase() });
    expect(authorizedInviteDestination(`/team-invite/${token}?extra=true`)).toBeNull();
    expect(authorizedInviteDestination("/dashboard")).toBeNull();
  });

  it("rejects malformed email before requesting a link", () => {
    expect(() => emailMagicLinkRequest("not-an-email", "https://newlook.stormbuddy.co", "/dashboard")).toThrow("Enter a valid email address.");
  });
});

describe("existing-account password recovery", () => {
  it("uses only the public recovery route and cannot create an account", () => {
    const request = passwordRecoveryRequest(" Owner@Topshield.com ", "https://newlook.stormbuddy.co");
    expect(request.email).toBe("owner@topshield.com");
    expect(request.options.redirectTo).toBe("https://newlook.stormbuddy.co/reset-password");
    expect(request).not.toHaveProperty("options.shouldCreateUser");
  });
});
