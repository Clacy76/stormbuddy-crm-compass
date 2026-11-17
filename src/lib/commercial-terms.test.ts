import { describe, expect, it } from "vitest";
import {
  callCountsTowardUsage, COMMERCIAL_TERMS_VERSION, cycleOverageCents, cycleOverageMinutes,
  EMAIL_TERMS, emailQuote, reconcileCampaign, VOICE_TERMS, voiceUsageState,
} from "./commercial-terms";

describe("email campaign pricing (owner-authorized rates)", () => {
  it("matches the authorized examples: 500→$5, 1000→$10, 5000→$50, 10000→$100", () => {
    expect(emailQuote(500)?.priceCents).toBe(500);
    expect(emailQuote(1000)?.priceCents).toBe(1000);
    expect(emailQuote(5000)?.priceCents).toBe(5000);
    expect(emailQuote(10000)?.priceCents).toBe(10000);
  });
  it("applies the $5 minimum below 500 recipients", () => {
    const q = emailQuote(250);
    expect(q?.priceCents).toBe(500);
    expect(q?.minimumApplied).toBe(true);
  });
  it("has no recurring fee and stamps the terms version", () => {
    expect(EMAIL_TERMS.recurringFee).toBe(false);
    expect(emailQuote(100)?.version).toBe(COMMERCIAL_TERMS_VERSION);
  });
  it("returns null for an empty audience", () => {
    expect(emailQuote(0)).toBeNull();
  });
});

describe("campaign credit reconciliation", () => {
  it("fully releases credit when the campaign never started", () => {
    const r = reconcileCampaign(1000, 0, false);
    expect(r).toMatchObject({ chargedRecipients: 0, releasedRecipients: 1000, release: true, reason: "never_started_full_release" });
  });
  it("fully releases credit when every send failed before any was accepted", () => {
    const r = reconcileCampaign(1000, 0, true);
    expect(r.chargedRecipients).toBe(0);
    expect(r.releasedRecipients).toBe(1000);
  });
  it("keeps the disclosed $5 minimum once a campaign actually starts", () => {
    const r = reconcileCampaign(1000, 120, true);
    expect(r.chargedRecipients).toBe(500); // $5 minimum = 500-recipient equivalent
    expect(r.releasedRecipients).toBe(500);
    expect(r.reason).toBe("started_minimum_applies");
  });
  it("releases only the unsent remainder above the minimum", () => {
    const r = reconcileCampaign(1000, 800, true);
    expect(r.chargedRecipients).toBe(800);
    expect(r.releasedRecipients).toBe(200);
    expect(r.reason).toBe("started_partial_release");
  });
  it("releases nothing when all reserved sends were accepted", () => {
    const r = reconcileCampaign(1000, 1000, true);
    expect(r.releasedRecipients).toBe(0);
    expect(r.release).toBe(false);
  });
});

describe("voice allowance aggregation", () => {
  it("rounds the total cycle overage up once, not per call", () => {
    // Two 30-second calls total 60 seconds: one aggregate minute, not two per-call minutes.
    expect(cycleOverageMinutes(300 * 60 + 60)).toBe(1);
    expect(cycleOverageMinutes(300 * 60 + 61)).toBe(2);
    expect(cycleOverageMinutes(300 * 60)).toBe(0);
    expect(cycleOverageMinutes(300 * 60 + 119)).toBe(2);
  });
  it("prices overage at $0.30 per minute", () => {
    expect(cycleOverageCents(300 * 60 + 60)).toBe(30);
    expect(cycleOverageCents(300 * 60 + 61)).toBe(60);
    expect(VOICE_TERMS.overageCentsPerMinute).toBe(30);
    expect(VOICE_TERMS.includedMinutesPerCycle).toBe(300);
  });
  it("counts connected voicemail but not ringing or retries", () => {
    expect(callCountsTowardUsage({ connected: true, isRetry: false })).toBe(true);
    expect(callCountsTowardUsage({ connected: false, isRetry: false })).toBe(false);
    expect(callCountsTowardUsage({ connected: true, isRetry: true })).toBe(false);
  });
  it("has no rollover and no per-seat multiplication", () => {
    expect(VOICE_TERMS.rollover).toBe(false);
    expect(VOICE_TERMS.perSeat).toBe(false);
  });
});

describe("voice usage state, alerts and caps", () => {
  it("alerts at 80% and 100%", () => {
    expect(voiceUsageState(240 * 60, { overageEnabled: false, overageCapCents: null }).alert).toBe("warn80");
    expect(voiceUsageState(300 * 60, { overageEnabled: false, overageCapCents: null }).alert).toBe("exhausted");
    expect(voiceUsageState(100 * 60, { overageEnabled: false, overageCapCents: null }).alert).toBe("ok");
  });
  it("pauses at exhaustion by default", () => {
    expect(voiceUsageState(301 * 60, { overageEnabled: false, overageCapCents: null }).paused).toBe(true);
  });
  it("continues with owner-enabled metered overage until the cap", () => {
    const s = voiceUsageState(310 * 60, { overageEnabled: true, overageCapCents: 500 });
    expect(s.paused).toBe(false);
    expect(s.overageCents).toBe(300);
    const capped = voiceUsageState(320 * 60, { overageEnabled: true, overageCapCents: 500 });
    expect(capped.capReached).toBe(true);
    expect(capped.paused).toBe(true);
  });
});
