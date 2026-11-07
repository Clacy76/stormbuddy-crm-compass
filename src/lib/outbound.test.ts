import { describe, it, expect } from "vitest";
import { recipientReasons, campaignBlocks, isOptOut, OUTBOUND_VOICE_TERMS } from "./outbound";

const consent = { phone: "+12145550100", channel: "ai_voice_call", consent_text: "I agree to AI-generated calls from Acme Roofing", signer_name: "Ann Lee", evidence_ref: "esign-123", captured_at: "2026-11-01", revoked_at: null };
// 2026-11-07 17:00 UTC = 11:00 in Texas
const ctx = { now: new Date("2026-11-07T17:00:00Z"), dnc: new Set<string>(), recentAttempts: () => 0, maxAttempts: 1, startHour: 9, endHour: 19 };

describe("outbound eligibility", () => {
  it("HarborShield enrollment alone is not consent", () => {
    expect(recipientReasons({ phone: "+12145550100", state: "TX", harborshieldEnrolled: true, consent: null }, ctx)).toContain("no_ai_voice_consent");
  });
  it("valid consent in Texas at 11am is eligible", () => {
    expect(recipientReasons({ phone: "+12145550100", state: "TX", consent }, ctx)).toEqual([]);
  });
  it("revoked consent, DNC, and repeat calls are blocked", () => {
    const r = recipientReasons({ phone: "+12145550100", state: "TX", consent: { ...consent, revoked_at: "2026-11-02" } }, { ...ctx, dnc: new Set(["+12145550100"]), recentAttempts: () => 1 });
    expect(r).toEqual(expect.arrayContaining(["consent_revoked", "on_dnc", "frequency_limit"]));
  });
  it("8pm Texas time is outside the 9am–7pm campaign window", () => {
    expect(recipientReasons({ phone: "+12145550100", state: "TX", consent }, { ...ctx, now: new Date("2026-11-08T02:00:00Z") })).toContain("outside_calling_hours");
  });
  it("unknown state is ineligible", () => {
    expect(recipientReasons({ phone: "+12145550100", state: null, consent }, ctx)).toContain("unknown_jurisdiction");
  });
  it("live mode needs outbound on and legal review; dry run does not", () => {
    const g = { outboundEnabled: false, legalReviewed: false, approved: true, callerIdVerified: true, dryRun: true, callsSoFar: 0, maxCalls: 5, spentCents: 0, maxSpendCents: 500 };
    expect(campaignBlocks(g)).toEqual([]);
    expect(campaignBlocks({ ...g, dryRun: false })).toEqual(["outbound_disabled", "legal_review_missing"]);
  });
  it("opt-out phrases are detected", () => { expect(isOptOut("please take me off your list")).toBe(true); expect(isOptOut("yes Tuesday works")).toBe(false); });
  it("outbound add-on is a $199 draft with billing off", () => { expect(OUTBOUND_VOICE_TERMS.monthlyCents).toBe(19900); expect(OUTBOUND_VOICE_TERMS.billingActive).toBe(false); });
});
