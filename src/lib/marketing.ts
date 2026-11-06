/**
 * Marketing Center pure logic: pricing quotes, audience building, campaign
 * status machine, credit accounting and website packages. No I/O — the server
 * functions and tests share these rules so money math stays testable.
 */

export interface MarketingSettings {
  rateCentsPerRecipient: number | null;
  minimumCents: number | null;
  monthlyCapCents: number | null;
}

export type Quote =
  | { ok: true; priceCents: number; perRecipientCents: number }
  | { ok: false; reason: "unconfigured" | "no_recipients" | "over_cap" };

/** Exact price for a deduplicated recipient list. Blocked until an admin sets rates. */
export function quoteCampaign(recipientCount: number, s: MarketingSettings): Quote {
  if (recipientCount <= 0) return { ok: false, reason: "no_recipients" };
  if (!s.rateCentsPerRecipient || s.rateCentsPerRecipient <= 0) return { ok: false, reason: "unconfigured" };
  const priceCents = Math.max(s.minimumCents ?? 0, recipientCount * s.rateCentsPerRecipient);
  if (s.monthlyCapCents != null && priceCents > s.monthlyCapCents) return { ok: false, reason: "over_cap" };
  return { ok: true, priceCents, perRecipientCents: s.rateCentsPerRecipient };
}

export interface AudienceContact {
  id?: string | null;
  email?: string | null;
  name?: string | null;
}

export interface AudienceResult {
  recipients: { email: string; name: string | null; id: string | null }[];
  excluded: { email: string | null; reason: "missing_email" | "invalid_email" | "duplicate" | "unsubscribed" }[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Build a send-ready audience from CRM contacts. Dedupes by lowercase email,
 * drops missing/invalid addresses and anything on the suppression list, and
 * records why each contact was excluded so the UI can show honest counts.
 */
export function buildAudience(contacts: AudienceContact[], suppressedEmails: ReadonlySet<string>): AudienceResult {
  const seen = new Set<string>();
  const recipients: AudienceResult["recipients"] = [];
  const excluded: AudienceResult["excluded"] = [];
  for (const c of contacts) {
    const raw = (c.email ?? "").trim().toLowerCase();
    if (!raw) { excluded.push({ email: null, reason: "missing_email" }); continue; }
    if (!EMAIL_RE.test(raw)) { excluded.push({ email: raw, reason: "invalid_email" }); continue; }
    if (seen.has(raw)) { excluded.push({ email: raw, reason: "duplicate" }); continue; }
    seen.add(raw);
    if (suppressedEmails.has(raw)) { excluded.push({ email: raw, reason: "unsubscribed" }); continue; }
    recipients.push({ email: raw, name: c.name ?? null, id: c.id ?? null });
  }
  return { recipients, excluded };
}

export type CampaignStatus =
  | "draft" | "quoted" | "paid" | "scheduled" | "sending" | "sent" | "canceled" | "failed";

const TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  draft: ["quoted", "canceled"],
  quoted: ["paid", "draft", "canceled"],
  paid: ["scheduled", "sending", "canceled"],
  scheduled: ["sending", "canceled"], // canceling a scheduled campaign stops unsent deliveries
  sending: ["sent", "failed"],
  sent: [],
  canceled: [],
  failed: ["draft"],
};

/** Status machine — the server enforces this so a sent campaign can never be re-sent. */
export function canTransition(from: CampaignStatus, to: CampaignStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export interface Credit {
  recipientsTotal: number;
  recipientsUsed: number;
  status: "pending" | "active" | "depleted" | "refunded" | "canceled";
}

export function creditRemaining(c: Credit): number {
  return Math.max(0, c.recipientsTotal - c.recipientsUsed);
}

/** A credit covers a send only when it is active and has enough remaining recipients. */
export function creditCovers(c: Credit, count: number): boolean {
  return c.status === "active" && creditRemaining(c) >= count && count > 0;
}

/** Result of debiting a credit; status flips to depleted exactly at zero. */
export function debitCredit(c: Credit, count: number): Credit | null {
  if (!creditCovers(c, count)) return null;
  const used = c.recipientsUsed + count;
  return { ...c, recipientsUsed: used, status: used >= c.recipientsTotal ? "depleted" : "active" };
}

export interface WebsitePackage {
  id: string;
  label: string;
  description: string;
  /** null = price not configured by platform admin → "Request a quote". */
  priceCents: number | null;
}

/**
 * Buddy Build website service choices. Prices are platform-admin configurable;
 * with no configured price every choice shows "Request a quote" — never an
 * invented number. IDs match the public Buddy Build offering on stormbuddy.co.
 */
export const WEBSITE_PACKAGES: WebsitePackage[] = [
  { id: "new_site", label: "New site", description: "No website yet, or starting fresh with a new brand. Branded domain, services, service areas, gallery and lead capture.", priceCents: null },
  { id: "rebuild", label: "Rebuild my site", description: "Replace an outdated site. Includes a review of your existing URLs and SEO redirects so rankings are preserved.", priceCents: null },
  { id: "connect_existing", label: "Connect my existing website", description: "Keep your site and route its quote/contact forms into StormBuddy leads with attribution and duplicate protection.", priceCents: null },
  { id: "update", label: "Update my site", description: "Content, photo, service or service-area changes to a site Buddy Build manages for you.", priceCents: null },
];

/** Public Buddy Build offering on the Storm Buddy marketing site (no private data). */
export const BUDDY_BUILD_PUBLIC_URL = "https://stormbuddy.co/buddy-build";

export function packagePriceLabel(p: WebsitePackage): string {
  return p.priceCents == null ? "Request a quote" : `$${(p.priceCents / 100).toFixed(2)}`;
}

/** Idempotency key for one recipient of one campaign — retries never double-send. */
export function recipientKey(campaignId: string, email: string): string {
  return `mktg-${campaignId}-${email.trim().toLowerCase()}`;
}
