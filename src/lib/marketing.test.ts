import { describe, expect, it } from "vitest";
import {
  buildAudience, canTransition, creditCovers, creditRemaining, debitCredit,
  packagePriceLabel, quoteCampaign, recipientKey, WEBSITE_PACKAGES,
} from "./marketing";

const settings = { rateCentsPerRecipient: 12, minimumCents: 499, monthlyCapCents: null };

describe("campaign pricing", () => {
  it("prices per deduplicated recipient with a minimum", () => {
    expect(quoteCampaign(100, settings)).toEqual({ ok: true, priceCents: 1200, perRecipientCents: 12 });
    expect(quoteCampaign(10, settings)).toEqual({ ok: true, priceCents: 499, perRecipientCents: 12 });
  });
  it("blocks checkout when the platform rate is unconfigured", () => {
    expect(quoteCampaign(100, { rateCentsPerRecipient: null, minimumCents: null, monthlyCapCents: null })).toEqual({ ok: false, reason: "unconfigured" });
    expect(quoteCampaign(0, settings)).toEqual({ ok: false, reason: "no_recipients" });
  });
  it("enforces the monthly cap", () => {
    const q = quoteCampaign(1000, { ...settings, monthlyCapCents: 5000 });
    expect(q).toEqual({ ok: false, reason: "over_cap" });
  });
});

describe("audience building", () => {
  const contacts = [
    { id: "1", email: "Jane@Example.com", name: "Jane" },
    { id: "2", email: "jane@example.com", name: "Jane dupe" },
    { id: "3", email: "not-an-email", name: "Bad" },
    { id: "4", email: "", name: "No email" },
    { id: "5", email: "opted-out@example.com", name: "Unsub" },
    { id: "6", email: "bob@example.com", name: "Bob" },
  ];
  it("dedupes, validates and suppresses with reasons", () => {
    const r = buildAudience(contacts, new Set(["opted-out@example.com"]));
    expect(r.recipients.map((x) => x.email)).toEqual(["jane@example.com", "bob@example.com"]);
    const reasons = r.excluded.map((x) => x.reason).sort();
    expect(reasons).toEqual(["duplicate", "invalid_email", "missing_email", "unsubscribed"]);
  });
  it("returns empty audience for empty input", () => {
    expect(buildAudience([], new Set()).recipients).toEqual([]);
  });
});

describe("campaign status machine", () => {
  it("allows the happy path draft→quoted→paid→scheduled→sending→sent", () => {
    expect(canTransition("draft", "quoted")).toBe(true);
    expect(canTransition("quoted", "paid")).toBe(true);
    expect(canTransition("paid", "scheduled")).toBe(true);
    expect(canTransition("scheduled", "sending")).toBe(true);
    expect(canTransition("sending", "sent")).toBe(true);
  });
  it("never re-sends a sent or canceled campaign", () => {
    expect(canTransition("sent", "sending")).toBe(false);
    expect(canTransition("canceled", "sending")).toBe(false);
    expect(canTransition("sent", "draft")).toBe(false);
  });
  it("allows canceling a scheduled campaign to stop unsent deliveries", () => {
    expect(canTransition("scheduled", "canceled")).toBe(true);
    expect(canTransition("paid", "canceled")).toBe(true);
  });
});

describe("campaign credits", () => {
  const credit = { recipientsTotal: 500, recipientsUsed: 100, status: "active" as const };
  it("tracks remaining and coverage", () => {
    expect(creditRemaining(credit)).toBe(400);
    expect(creditCovers(credit, 400)).toBe(true);
    expect(creditCovers(credit, 401)).toBe(false);
    expect(creditCovers({ ...credit, status: "pending" }, 10)).toBe(false);
  });
  it("debits exactly once and depletes at zero", () => {
    const d = debitCredit(credit, 400);
    expect(d).toEqual({ recipientsTotal: 500, recipientsUsed: 500, status: "depleted" });
    expect(debitCredit(credit, 401)).toBeNull();
    expect(debitCredit({ ...credit, status: "refunded" }, 1)).toBeNull();
  });
});

describe("Buddy Build website packages", () => {
  it("offers the four Buddy Build paths matching the public offering", () => {
    expect(WEBSITE_PACKAGES.map((p) => p.id)).toEqual(["new_site", "rebuild", "connect_existing", "update"]);
  });
  it("shows Request a quote when no price is configured", () => {
    for (const p of WEBSITE_PACKAGES) expect(packagePriceLabel(p)).toBe("Request a quote");
  });
  it("formats a configured price", () => {
    expect(packagePriceLabel({ id: "new_site", label: "New site", description: "", priceCents: 24900 })).toBe("$249.00");
  });
});

describe("recipient idempotency", () => {
  it("is stable per campaign+email and case-insensitive", () => {
    expect(recipientKey("c1", "A@B.com")).toBe(recipientKey("c1", "a@b.com"));
    expect(recipientKey("c1", "a@b.com")).not.toBe(recipientKey("c2", "a@b.com"));
  });
});
