import { describe, expect, it } from "vitest";
import { authorizedInviteDestination, emailMagicLinkRequest, googleOAuthRedirect, passwordRecoveryRequest, passwordSignInRequest, safeAuthDestination, validateNewPassword } from "./auth-entry";

describe("existing-account CRM entry", () => {
  it("uses email and password without creating an account or requiring a supplier", () => {
    expect(passwordSignInRequest(" Partner@Example.com ", "correct horse battery staple")).toEqual({
      email: "partner@example.com",
      password: "correct horse battery staple",
    });
  });

  it("requires a password and a valid email", () => {
    expect(() => passwordSignInRequest("person@example.com", "")).toThrow("Enter your password.");
    expect(() => passwordSignInRequest("not-an-email", "password")).toThrow("Enter a valid email address.");
  });

  it("never creates an arbitrary account from the main email-link page", () => {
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
    const project = "b".repeat(48);
    expect(authorizedInviteDestination(`/join/${project}`)).toEqual({ kind: "homeowner", token: project });
    expect(authorizedInviteDestination(`/join/${project}?room=1`)).toEqual({ kind: "room", token: project });
    expect(authorizedInviteDestination(`/join/${project}?room=0`)).toBeNull();
    expect(authorizedInviteDestination("/dashboard")).toBeNull();
  });

  it("returns Google to the public auth page and preserves an invitation destination", () => {
    const token = "a".repeat(64);
    expect(googleOAuthRedirect("https://newlook.stormbuddy.co", `/admin-invite/${token}`)).toBe(`https://newlook.stormbuddy.co/auth?redirect=%2Fadmin-invite%2F${token}`);
    expect(googleOAuthRedirect("https://newlook.stormbuddy.co", "https://evil.test/steal")).toBe("https://newlook.stormbuddy.co/auth?redirect=%2Fdashboard");
  });

  it("rejects malformed email before requesting a link", () => {
    expect(() => emailMagicLinkRequest("not-an-email", "https://newlook.stormbuddy.co", "/dashboard")).toThrow("Enter a valid email address.");
  });
});

describe("invited-account password setup", () => {
  it("accepts a matching password of at least 8 characters", () => {
    expect(validateNewPassword("12345678", "12345678")).toBe("12345678");
  });

  it("rejects short, mismatched and overlong passwords", () => {
    expect(() => validateNewPassword("1234567", "1234567")).toThrow("at least 8");
    expect(() => validateNewPassword("12345678", "12345679")).toThrow("do not match");
    expect(() => validateNewPassword("x".repeat(73), "x".repeat(73))).toThrow("no more than 72");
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

describe("invite return path", () => {
  it("keeps the team invite through the sign-in redirect", () => {
    const token = "C".repeat(64);
    expect(authorizedInviteDestination(safeAuthDestination(`/team-invite/${token}`))).toEqual({ kind: "team", token });
  });
});
