/**
 * First on the Door AI outbound voice — pure eligibility rules (no I/O).
 * HarborShield enrollment, monitoring opt-in, or a generic "call" checkbox are NOT consent:
 * only a recorded, unrevoked, channel-specific AI-voice consent for that exact number counts.
 * Outbound is OFF by default and every gate below must pass before any dial.
 */
export const OUTBOUND_VOICE_TERMS = { status: "draft" as const, monthlyCents: 19900, separateFromInboundPackage: true, billingActive: false };

/** Federal TCPA window is 8am–9pm local; some states are stricter. Unknown state = ineligible. */
export const STATE_RULES: Record<string, { tz: string; start: number; end: number; blocked?: string }> = {
  TX: { tz: "America/Chicago", start: 9, end: 21 }, OK: { tz: "America/Chicago", start: 8, end: 20 },
  FL: { tz: "America/New_York", start: 8, end: 20 }, LA: { tz: "America/Chicago", start: 8, end: 20 },
  KS: { tz: "America/Chicago", start: 8, end: 21 }, NE: { tz: "America/Chicago", start: 8, end: 21 },
  CO: { tz: "America/Denver", start: 8, end: 21 }, MO: { tz: "America/Chicago", start: 8, end: 21 },
  AR: { tz: "America/Chicago", start: 8, end: 21 }, GA: { tz: "America/New_York", start: 8, end: 21 },
  NC: { tz: "America/New_York", start: 8, end: 21 }, AL: { tz: "America/Chicago", start: 8, end: 20 },
  MS: { tz: "America/Chicago", start: 8, end: 20 }, TN: { tz: "America/Chicago", start: 8, end: 21 },
};

export type Reason = "no_ai_voice_consent" | "consent_revoked" | "consent_incomplete" | "consent_number_mismatch" | "on_dnc" | "unknown_jurisdiction" | "jurisdiction_blocked" | "outside_calling_hours" | "frequency_limit" | "no_verified_caller_id" | "campaign_not_approved" | "outbound_disabled" | "legal_review_missing" | "cap_reached";

export interface Consent { phone: string; channel: string; consent_text: string; signer_name: string; evidence_ref: string; captured_at: string; revoked_at: string | null }
export interface Candidate { phone: string | null; state: string | null; harborshieldEnrolled?: boolean; consent: Consent | null }
export interface Ctx { now: Date; dnc: Set<string>; recentAttempts: (phone: string) => number; maxAttempts: number; startHour: number; endHour: number }

export function localHour(now: Date, tz: string): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(now));
}

export function recipientReasons(c: Candidate, x: Ctx): Reason[] {
  const r: Reason[] = [];
  const ok = c.consent;
  if (!ok || ok.channel !== "ai_voice_call") r.push("no_ai_voice_consent"); // enrollment alone never counts
  else {
    if (ok.revoked_at) r.push("consent_revoked");
    if (!ok.consent_text.trim() || !ok.signer_name.trim() || !ok.evidence_ref.trim() || !ok.captured_at) r.push("consent_incomplete");
    if (!c.phone || ok.phone !== c.phone) r.push("consent_number_mismatch");
  }
  if (c.phone && x.dnc.has(c.phone)) r.push("on_dnc");
  const rule = c.state ? STATE_RULES[c.state] : undefined;
  if (!rule) r.push("unknown_jurisdiction");
  else {
    if (rule.blocked) r.push("jurisdiction_blocked");
    const h = localHour(x.now, rule.tz);
    if (h < Math.max(rule.start, x.startHour) || h >= Math.min(rule.end, x.endHour)) r.push("outside_calling_hours");
  }
  if (c.phone && x.recentAttempts(c.phone) >= x.maxAttempts) r.push("frequency_limit");
  return r;
}

export interface Gates { outboundEnabled: boolean; legalReviewed: boolean; approved: boolean; callerIdVerified: boolean; dryRun: boolean; callsSoFar: number; maxCalls: number; spentCents: number; maxSpendCents: number }

/** Campaign-level gates. Dry run only needs approval + caller ID; live needs everything. */
export function campaignBlocks(g: Gates): Reason[] {
  const r: Reason[] = [];
  if (!g.approved) r.push("campaign_not_approved");
  if (!g.callerIdVerified) r.push("no_verified_caller_id");
  if (g.callsSoFar >= g.maxCalls || g.spentCents >= g.maxSpendCents) r.push("cap_reached");
  if (!g.dryRun) { if (!g.outboundEnabled) r.push("outbound_disabled"); if (!g.legalReviewed) r.push("legal_review_missing"); }
  return r;
}

/** Spoken/texted opt-out phrases that must immediately add the number to DNC. */
export const isOptOut = (t: string) => /\b(stop|unsubscribe|do not call|don't call|remove me|take me off|opt out)\b/i.test(t);

export const REASON_LABEL: Record<Reason, string> = {
  no_ai_voice_consent: "No AI-call consent on file", consent_revoked: "Consent revoked", consent_incomplete: "Consent record incomplete",
  consent_number_mismatch: "Consent is for a different number", on_dnc: "On do-not-call list", unknown_jurisdiction: "State unknown or not supported",
  jurisdiction_blocked: "State blocked", outside_calling_hours: "Outside allowed local hours", frequency_limit: "Already called recently",
  no_verified_caller_id: "No verified caller ID", campaign_not_approved: "Not approved by StormBuddy", outbound_disabled: "Outbound calling is off",
  legal_review_missing: "Legal review not recorded", cap_reached: "Call or spend cap reached",
};
