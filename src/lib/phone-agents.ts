export type PhoneProduct = "inbound" | "outbound";
/** Customer-facing product labels — never blend the two. */
export const PRODUCT_LABEL: Record<PhoneProduct, string> = { inbound: "Inbound Receptionist", outbound: "Jackie Outbound" };
/** Jackie Outbound's identity is fixed; inbound receptionists are named by each company. */
export const OUTBOUND_AGENT_NAME = "Jackie";

/** Jackie Outbound (First on the Door Voice) — DRAFT, billing not active; usage is metered separately from inbound. */
export const OUTBOUND_AGENT_TERMS = { status: "draft" as const, monthlyCents: 19900, usageBilledSeparately: true, billingActive: false };

/** Each product's minutes come only from its own usage rows. */
export const usageForProduct = (rows: { product?: string | null; connected_seconds?: number | null }[], p: PhoneProduct) =>
  rows.filter((r) => (r.product ?? "inbound_receptionist") === (p === "inbound" ? "inbound_receptionist" : "outbound_jackie")).reduce((t, r) => t + (r.connected_seconds ?? 0), 0);

/**
 * Inbound Receptionist package — DRAFT terms, pending carrier/AI cost validation.
 * Not wired to Stripe or any live charge. Existing customers' pricing is unchanged.
 * The phone agent is its own add-on: it never also bills the generic $75 Stormy AI seat.
 */
export const PHONE_AGENT_TERMS = {
  status: "draft" as const,
  version: "2026-11-07.draft1",
  monthlyCentsPerAgent: 15000,
  includedNumbersPerAgent: 1,
  includedInboundMinutesPerAgent: 300,
  overageCentsPerMinute: 25,
  extraNumberCentsPerMonth: 1000,
  billsGenericAiSeat: false,
  outboundIncluded: false, // any outbound (First on the Door) tier is separate and requires opt-in + consent
};

/** Platform safety limits on number purchasing. */
export const PHONE_LIMITS = { maxNumbersPerAgent: 5, maxPurchasesPerDay: 5 };

export interface PhoneEstimate { agents: number; extraNumbers: number; overageMinutes: number; baseCents: number; numbersCents: number; overageCents: number; totalCents: number }

/** Monthly estimate. Usage seconds aggregate per agent; overage rounds up once per agent, not per call. */
export function phoneEstimate(agents: { numbers: number; connectedSeconds: number }[]): PhoneEstimate {
  const t = PHONE_AGENT_TERMS;
  let extraNumbers = 0, overageMinutes = 0;
  for (const a of agents) {
    extraNumbers += Math.max(0, a.numbers - t.includedNumbersPerAgent);
    overageMinutes += Math.max(0, Math.ceil(a.connectedSeconds / 60) - t.includedInboundMinutesPerAgent);
  }
  const baseCents = agents.length * t.monthlyCentsPerAgent;
  const numbersCents = extraNumbers * t.extraNumberCentsPerMonth;
  const overageCents = overageMinutes * t.overageCentsPerMinute;
  return { agents: agents.length, extraNumbers, overageMinutes, baseCents, numbersCents, overageCents, totalCents: baseCents + numbersCents + overageCents };
}

/** Exact typed confirmations required for paid/destructive Twilio actions. */
export const buyPhrase = (n: string) => `BUY ${n}`;
export const releasePhrase = (n: string) => `RELEASE ${n}`;

export const E164_US = /^\+1[0-9]{10}$/;
export const AREA_CODE = /^[2-9][0-9]{2}$/;
export const money = (c: number) => `$${(c / 100).toFixed(2)}`;
