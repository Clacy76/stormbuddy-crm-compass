import { describe, expect, it, vi } from "vitest";
import { classifyProviderFailure, duplicateDelivery, proposalContentHash, safeSenderName, settleProviderAttempt, verifiedReplyTo, type ProposalDeliveryRecord } from "./proposal-delivery";

const record = (patch: Partial<ProposalDeliveryRecord> = {}): ProposalDeliveryRecord => ({
  id: "delivery-1", outcome: "accepted", delivery_mode: "connected_mailbox", actual_sender: "Owner <owner@company.com>", recipient: "customer@example.com", reply_to: "owner@company.com", provider_outcome: "gmail_accepted", provider_message_id: "gmail-1", error_message: null, created_at: "2026-11-18T19:00:00Z", completed_at: "2026-11-18T19:00:01Z", ...patch,
});

describe("proposal delivery safeguards", () => {
  it("accepts a connected Gmail receipt and records the real provider outcome", async () => {
    const send = vi.fn(async () => ({ providerMessageId: "gmail-123", providerOutcome: "gmail_accepted" }));
    const result = await settleProviderAttempt(send, "connected_mailbox");
    expect(send).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ outcome: "accepted", providerMessageId: "gmail-123", providerOutcome: "gmail_accepted" });
  });

  it("requires a verified, valid tenant Reply-To and sanitizes sender display names", () => {
    expect(verifiedReplyTo("Owner@Company.com", "2026-11-18T00:00:00Z")).toBe("owner@company.com");
    expect(verifiedReplyTo("owner@company.com", null)).toBeNull();
    expect(verifiedReplyTo("owner@company.com\r\nBcc: other@example.com", "2026-11-18T00:00:00Z")).toBeNull();
    expect(safeSenderName('Top "Of" The\nHouse')).toBe("Top Of The House");
  });

  it("offers explicit fallback only after a definitive mailbox rejection or disconnect", async () => {
    const rejected = await settleProviderAttempt(vi.fn(async () => { throw Object.assign(new Error("Mailbox rejected"), { providerStatus: 403 }); }), "connected_mailbox");
    expect(rejected).toMatchObject({ outcome: "rejected", canFallback: true });
    const disconnected = classifyProviderFailure(Object.assign(new Error("Disconnected"), { code: "mailbox_disconnected" }));
    expect(disconnected).toMatchObject({ outcome: "rejected", canFallback: true });
  });

  it("never offers fallback after an ambiguous timeout or missing receipt", async () => {
    const send = vi.fn(async () => { throw new TypeError("fetch timeout"); });
    const result = await settleProviderAttempt(send, "connected_mailbox");
    expect(result).toMatchObject({ outcome: "unconfirmed", canFallback: false });
    expect(result.error).toContain("check the provider's Sent folder");
    expect(classifyProviderFailure(Object.assign(new Error("No receipt"), { providerStatus: 500 })).canFallback).toBe(false);
    expect(classifyProviderFailure(Object.assign(new Error("Provider timeout"), { providerStatus: 408 }))).toMatchObject({ outcome: "unconfirmed", canFallback: false });
  });

  it("accepts an explicit Storm Buddy fallback and reports suppression honestly", async () => {
    const accepted = await settleProviderAttempt(vi.fn(async () => ({ providerMessageId: "app-1", providerOutcome: "stormbuddy_accepted" })), "stormbuddy");
    expect(accepted.outcome).toBe("accepted");
    const suppressed = await settleProviderAttempt(vi.fn(async () => ({ providerMessageId: null, providerOutcome: "recipient_suppressed", suppressed: true })), "stormbuddy");
    expect(suppressed).toMatchObject({ outcome: "suppressed", error: expect.stringContaining("No email was sent") });
  });

  it("fingerprints exact reviewed content so a fresh key cannot bypass duplicate protection", async () => {
    const content = { recipient: "customer@example.com", subject: "Roof proposal", text: "Total: $2,002", attachments: [] };
    const first = await proposalContentHash(content);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(await proposalContentHash({ ...content })).toBe(first);
    expect(await proposalContentHash({ ...content, text: "Total: $2,003" })).not.toBe(first);
  });

  it("returns the original audit result for a duplicate submission without sending again", () => {
    const existing = record();
    const duplicate = duplicateDelivery(existing);
    expect(duplicate).toMatchObject({ duplicate: true, outcome: "accepted", deliveryId: "delivery-1", actualSender: existing.actual_sender, sentAt: existing.completed_at });
    expect(duplicateDelivery(record({ outcome: "sending", completed_at: null }))).toMatchObject({ duplicate: true, outcome: "sending", ok: false });
  });
});
