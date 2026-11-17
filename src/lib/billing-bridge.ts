// Billing bridge: pure rules for the Stormbuddy 2.0 → StormBuddy CRM activation bridge.
// The marketing site (Stormbuddy 2.0) is the system of record for payments; this CRM only
// accepts signed entitlement events from it. No client-sent prices, no self-reported status.
import { z } from "zod";

export const billingEventSchema = z.object({
  event_id: z.string().min(8).max(120),
  environment: z.enum(["sandbox", "live"]),
  kind: z.enum(["activated", "updated", "past_due", "canceled"]),
  occurred_at: z.string().datetime({ offset: true }),
  customer: z.object({
    email: z.string().email().max(200),
    name: z.string().max(200).optional(),
    external_user_id: z.string().max(120).optional(),
  }),
  company: z.object({
    name: z.string().trim().min(1).max(200),
    external_company_id: z.string().min(1).max(120),
  }),
  subscription: z.object({
    id: z.string().min(3).max(120),
    customer_id: z.string().max(120).optional(),
    status: z.string().max(40),
    product_key: z.string().max(120),
    extra_seats: z.number().int().min(0).max(200).default(0),
    agents: z.array(z.string().max(60)).max(20).default([]),
    jackie: z.boolean().default(false),
    first_on_door: z.object({
      subscribed: z.boolean(), payment_verified: z.boolean(),
      paid_through: z.string().datetime({ offset: true }),
      stripe_price_id: z.string().min(3).max(120),
      stripe_invoice_id: z.string().min(3).max(120),
      tier: z.enum(['email','sms','voice']).optional(),
    }).optional(),
    billing_cycle: z.enum(["monthly", "yearly"]).default("monthly"),
    current_period_end: z.string().max(40).nullable().optional(),
  }),
});
export type BillingEvent = z.infer<typeof billingEventSchema>;

/** Same-event retries may finish partial work; older or same-time competing snapshots cannot overwrite newer access. */
export function isStaleBillingEvent(
  existing: { source_event_id: string | null; source_occurred_at: string | null },
  incoming: Pick<BillingEvent, "event_id" | "occurred_at">,
): boolean {
  if (existing.source_event_id === incoming.event_id || !existing.source_occurred_at) return false;
  return Date.parse(incoming.occurred_at) <= Date.parse(existing.source_occurred_at);
}

export type ProductArea = "crm" | "buddyscope" | "unknown";

// Maps the marketing site's Stripe lookup keys to the product they belong to.
// BuddyScope is a separate app: its payments are acknowledged and recorded but never
// create CRM company access. Unknown keys are rejected so a mislabeled product can
// never silently activate the CRM.
export function mapProduct(productKey: string): ProductArea {
  const k = productKey.toLowerCase();
  if (k.includes("buddyscope")) return "buddyscope";
  if (k.includes("cip") || k.includes("crm") || k.includes("seat") || k.includes("agent") || k.includes("jackie")) return "crm";
  return "unknown";
}

// Mirrors Stormbuddy 2.0's subscriptionAccess rule: active/trialing/past_due count while
// the paid period is still running; canceled keeps access until the period already paid for
// ends. past_due is a grace state — the processor retries automatically.
export function hasAccess(status: string, periodEnd: string | null | undefined, now = Date.now()): boolean {
  const future = periodEnd == null || Date.parse(periodEnd) > now;
  if (["active", "trialing", "past_due"].includes(status)) return future;
  return status === "canceled" && periodEnd != null && future;
}

// Base plan includes 1 user; extra seats add on top, capped by the marketing site's MAX_SEATS.
export function seatLimit(extraSeats: number): number {
  return 1 + Math.max(0, Math.min(200, Math.floor(extraSeats)));
}

/** Dedicated paid add-on proof; Jackie alone, Core, trials and grace never activate automation. */
export function hasPaidFirstOnDoor(event: BillingEvent, now = Date.now()): boolean {
  const addon = event.subscription.first_on_door;
  return event.environment === 'live' && event.subscription.status === 'active'
    && event.kind !== 'canceled' && event.kind !== 'past_due'
    && mapProduct(event.subscription.product_key) === 'crm'
    && addon?.subscribed === true && addon.payment_verified === true
    && Date.parse(addon.paid_through) > now;
}

// Sandbox entitlements provision accounts so the flow can be tested end to end, but they
// must never count as live paid access.
export function isLiveEntitlement(environment: string, status: string, periodEnd: string | null | undefined, now = Date.now()): boolean {
  return environment === "live" && hasAccess(status, periodEnd, now);
}

/** Built-in measurements are included only with verified live CRM access; BuddyScope and sandbox rows never qualify. */
export function hasIncludedCrmSubscription(rows: readonly { product_area: string; environment: string; status: string; current_period_end: string | null | undefined }[], now = Date.now()): boolean {
  return rows.some((row) => row.product_area === "crm" && isLiveEntitlement(row.environment, row.status, row.current_period_end, now));
}

export interface MeasurementGrantRow { kind: string; scope: readonly string[] | null; revoked_at: string | null }

/** Why a company can (or cannot) use included measurements/estimates. Owner-internal grants are separate from paid subscriptions and never imply revenue. */
export function measurementAccess(
  entitlements: Parameters<typeof hasIncludedCrmSubscription>[0],
  grants: readonly MeasurementGrantRow[],
  now = Date.now(),
): { allowed: boolean; basis: "subscription" | "owner_internal" | "none" } {
  if (hasIncludedCrmSubscription(entitlements, now)) return { allowed: true, basis: "subscription" };
  if (grants.some((g) => g.kind === "owner_internal" && !g.revoked_at && (g.scope ?? []).includes("measurements"))) return { allowed: true, basis: "owner_internal" };
  return { allowed: false, basis: "none" };
}
