import { describe, expect, it } from "vitest";
import { consolidationHandoffCode, isRecommendedPrimary, loginRecommendationFor, newConsolidationToken, parseConsolidationHandoff, recentSignIn } from "./login-access";

const id = "123e4567-e89b-42d3-a456-426614174000";
const token = "a".repeat(64);

describe("login consolidation handoff", () => {
  it("round-trips a request and one-time token without exposing either in logs", () => {
    expect(parseConsolidationHandoff(consolidationHandoffCode(id, token))).toEqual({ requestId: id, token });
  });
  it("rejects incomplete, malformed and substituted handoffs", () => {
    expect(() => parseConsolidationHandoff(id)).toThrow("complete one-time handoff");
    expect(() => parseConsolidationHandoff(`${id}.${"a".repeat(63)}`)).toThrow();
    expect(() => parseConsolidationHandoff(`${id}.${token};DROP`)).toThrow();
  });
  it("creates unique 256-bit tokens", () => {
    const a = newConsolidationToken();
    const b = newConsolidationToken();
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(b).toMatch(/^[a-f0-9]{64}$/);
    expect(a).not.toBe(b);
  });
});

describe("recent verified sign-in", () => {
  const now = Date.parse("2026-11-17T21:24:00Z");
  it("accepts a sign-in no more than 30 minutes old", () => {
    expect(recentSignIn((now - 29 * 60_000) / 1000, now)).toBe(true);
    expect(recentSignIn((now - 30 * 60_000) / 1000, now)).toBe(true);
  });
  it("rejects stale, missing and future authentication", () => {
    expect(recentSignIn((now - 31 * 60_000) / 1000, now)).toBe(false);
    expect(recentSignIn(undefined, now)).toBe(false);
    expect(recentSignIn((now + 5 * 60_000) / 1000, now)).toBe(false);
  });
});

describe("owner-supplied primary recommendations", () => {
  it("keeps Curtis's platform-owner login primary and work email website-only", () => {
    const r = loginRecommendationFor("MRLACYSTOYOTAS@gmail.com")!;
    expect(r.primary).toBe("mrlacystoyotas@gmail.com");
    expect(r.alternates).toEqual([]);
    expect(r.websiteOnly).toEqual(["clacy@tothpros.com"]);
    expect(isRecommendedPrimary(r, "mrlacystoyotas@gmail.com")).toBe(true);
  });
  it("keeps Will's and Arturo's exact separate accounts in their own groups", () => {
    expect(loginRecommendationFor("williamhoward022@gmail.com")?.primary).toBe("whoward@tothpros.com");
    expect(loginRecommendationFor("turomags@yahoo.com")?.primary).toBe("arturo@stormbuddy.co");
    expect(loginRecommendationFor("arturo@tothshield.com")?.alternates).toContain("turomags@gmail.com");
  });
  it("does not infer a recommendation for an unknown or similar address", () => {
    expect(loginRecommendationFor("arturo@topshield.com")).toBeNull();
    expect(loginRecommendationFor("someone@example.com")).toBeNull();
  });
});
