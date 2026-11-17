export type PaymentEnvironment = "sandbox" | "live";

type SessionFacts = {
  status?: string | null;
  payment_status?: string | null;
  livemode?: boolean | null;
  amount_total?: number | null;
  currency?: string | null;
  metadata?: Record<string, string | null | undefined> | null;
};

/** Verified settlement alone is insufficient: amount and Stripe mode must also match the order. */
export function settledPaymentMatches(
  session: SessionFacts,
  environment: PaymentEnvironment,
  amountCents: number,
): boolean {
  return session.status === "complete"
    && (session.payment_status === "paid" || session.payment_status === "no_payment_required")
    && session.livemode === (environment === "live")
    && session.amount_total === amountCents
    && session.currency?.toLowerCase() === "usd";
}

/** Campaign credit quantity and quoted price must match the persisted company campaign. */
export function campaignAttributionMatches(
  campaign: { recipient_count: number; price_cents: number | null },
  recipients: number,
  priceCents: number,
): boolean {
  return campaign.recipient_count === recipients && campaign.price_cents === priceCents;
}

/** A signed Stripe event must still point at the same supplement, company and order. */
export function supplementAttributionMatches(
  session: SessionFacts,
  supplement: { id: string; order_no: string; company_id: string; price_cents: number },
  environment: PaymentEnvironment,
): boolean {
  return settledPaymentMatches(session, environment, supplement.price_cents)
    && session.metadata?.["supplementId"] === supplement.id
    && session.metadata?.["companyId"] === supplement.company_id
    && session.metadata?.["orderNo"] === supplement.order_no;
}
