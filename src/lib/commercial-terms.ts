/**
 * Versioned commercial terms — the single source of truth for email campaign
 * pricing and First on the Door voice allowances. UI, checkout, entitlements
 * and tests all read from here; every campaign/cycle stores a snapshot of the
 * version it was quoted under so later rate changes never apply retroactively.
 *
 * Owner-authorized 2026-11-06:
 *  - Email blasts: $0.01 per eligible recipient per campaign, $5 minimum.
 *    Each campaign is separately quoted and paid; one email to one recipient
 *    is one send; no recurring email add-on fee; dedupe/suppression BEFORE price.
 *  - Voice (First on the Door Full Outreach, when that tier is approved):
 *    300 connected AI voice minutes per monthly billing cycle per company,
 *    $0.30 per additional minute, domestic US only, no rollover, no per-seat
 *    multiplication. Connected seconds aggregate across the cycle and the TOTAL
 *    overage rounds up to the next minute (not per call). Connected voicemail
 *    time counts; unanswered/ringing does not; duplicate callbacks/retries are
 *    not charged. Pause at exhaustion by default; owner alerts at 80%/100%;
 *    optional owner-enabled metered overage with a spending cap and explicit
 *    rate approval. The pool is shared with any future Jackie allowance so
 *    customers are never double-charged; standalone Jackie pricing is unchanged.
 *  - First on the Door $99/$199/$299 subscription fees remain UNAPPROVED and
 *    disabled for live checkout.
 */
export const COMMERCIAL_TERMS_VERSION = "2026-11-06.v1";

export const EMAIL_TERMS = {
  rateCentsPerRecipient: 1,
  minimumCents: 500,
  /** Recipients covered by the minimum charge once a campaign actually starts. */
  minimumRecipientEquivalent: 500,
  recurringFee: false,
} as const;

export const VOICE_TERMS = {
  includedMinutesPerCycle: 300,
  overageCentsPerMinute: 30,
  domesticOnly: true,
  rollover: false,
  perSeat: false,
  pauseAtExhaustionDefault: true,
  alertThresholdsPct: [80, 100] as readonly number[],
} as const;

export interface EmailQuote {
  recipients: number;
  priceCents: number;
  rateCentsPerRecipient: number;
  minimumApplied: boolean;
  version: string;
}

/** Exact campaign price for a deduplicated, suppression-filtered recipient count. */
export function emailQuote(eligibleRecipients: number): EmailQuote | null {
  if (eligibleRecipients <= 0) return null;
  const raw = eligibleRecipients * EMAIL_TERMS.rateCentsPerRecipient;
  return {
    recipients: eligibleRecipients,
    priceCents: Math.max(EMAIL_TERMS.minimumCents, raw),
    rateCentsPerRecipient: EMAIL_TERMS.rateCentsPerRecipient,
    minimumApplied: raw < EMAIL_TERMS.minimumCents,
    version: COMMERCIAL_TERMS_VERSION,
  };
}

export interface ReconcileResult {
  /** Recipients that stay debited from the credit. */
  chargedRecipients: number;
  /** Recipients released back to the credit balance. */
  releasedRecipients: number;
  /** Whether a refund/release workflow should run. */
  release: boolean;
  reason: "never_started_full_release" | "started_minimum_applies" | "started_partial_release" | "fully_used";
}

/**
 * Reconcile a finished or canceled campaign against its reserved credit.
 * - Failed/canceled before ANY send: full release (refund workflow).
 * - Started: the disclosed $5 minimum (500-recipient equivalent) is kept;
 *   the unsent remainder above that is released.
 * Retries never charge twice because reconciliation keys off actual
 * provider-accepted sends, not attempts.
 */
export function reconcileCampaign(reservedRecipients: number, actualSent: number, started: boolean): ReconcileResult {
  if (!started || actualSent === 0) {
    return { chargedRecipients: 0, releasedRecipients: reservedRecipients, release: reservedRecipients > 0, reason: "never_started_full_release" };
  }
  const charged = Math.min(reservedRecipients, Math.max(actualSent, EMAIL_TERMS.minimumRecipientEquivalent));
  const released = reservedRecipients - charged;
  return {
    chargedRecipients: charged,
    releasedRecipients: released,
    release: released > 0,
    reason: released > 0 ? (actualSent < EMAIL_TERMS.minimumRecipientEquivalent ? "started_minimum_applies" : "started_partial_release") : "fully_used",
  };
}

/** Total cycle overage in whole minutes — seconds aggregate, then the TOTAL rounds up once. */
export function cycleOverageMinutes(totalConnectedSeconds: number, includedMinutes: number = VOICE_TERMS.includedMinutesPerCycle): number {
  const includedSeconds = includedMinutes * 60;
  if (totalConnectedSeconds <= includedSeconds) return 0;
  return Math.ceil((totalConnectedSeconds - includedSeconds) / 60);
}

export function cycleOverageCents(totalConnectedSeconds: number, includedMinutes: number = VOICE_TERMS.includedMinutesPerCycle): number {
  return cycleOverageMinutes(totalConnectedSeconds, includedMinutes) * VOICE_TERMS.overageCentsPerMinute;
}

export type VoiceAlert = "ok" | "warn80" | "exhausted";

export interface VoiceUsageState {
  connectedSeconds: number;
  includedSeconds: number;
  remainingSeconds: number;
  usedPct: number;
  alert: VoiceAlert;
  /** True when calling pauses: exhausted and the owner has not enabled metered overage. */
  paused: boolean;
  overageMinutes: number;
  overageCents: number;
  /** True when metered overage is on but the spending cap is reached. */
  capReached: boolean;
}

export function voiceUsageState(
  totalConnectedSeconds: number,
  opts: { overageEnabled: boolean; overageCapCents: number | null; includedMinutes?: number },
): VoiceUsageState {
  const includedSeconds = (opts.includedMinutes ?? VOICE_TERMS.includedMinutesPerCycle) * 60;
  const usedPct = includedSeconds === 0 ? 100 : Math.min(100, (totalConnectedSeconds / includedSeconds) * 100);
  const overageMinutes = cycleOverageMinutes(totalConnectedSeconds, opts.includedMinutes);
  const overageCents = overageMinutes * VOICE_TERMS.overageCentsPerMinute;
  const capReached = opts.overageEnabled && opts.overageCapCents != null && overageCents >= opts.overageCapCents;
  const exhausted = totalConnectedSeconds >= includedSeconds;
  const paused = exhausted && (!opts.overageEnabled || capReached);
  return {
    connectedSeconds: totalConnectedSeconds,
    includedSeconds,
    remainingSeconds: Math.max(0, includedSeconds - totalConnectedSeconds),
    usedPct,
    alert: exhausted ? "exhausted" : usedPct >= 80 ? "warn80" : "ok",
    paused,
    overageMinutes,
    overageCents,
    capReached,
  };
}

/** A call counts toward the pool only when connected (voicemail included), never for ringing, and retries are excluded. */
export function callCountsTowardUsage(call: { connected: boolean; isRetry: boolean }): boolean {
  return call.connected && !call.isRetry;
}
