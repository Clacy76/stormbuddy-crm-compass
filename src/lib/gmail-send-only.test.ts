import { describe, expect, it } from "vitest";
import { assertGmailNewMessage, assertGmailOperation, gmailSenderMessage, GOOGLE_IDENTITY_PATH, GMAIL_SEND_PATH, verifiedGoogleEmail } from "./gmail-send-only";
import { buildGmailRaw } from "./mail-format";

describe("Gmail send-only rules", () => {
  it("allows basic identity and sending, not Gmail mailbox profile", () => {
    expect(() => assertGmailOperation(GOOGLE_IDENTITY_PATH)).not.toThrow();
    expect(() => assertGmailOperation(GMAIL_SEND_PATH, "POST")).not.toThrow();
    expect(() => assertGmailOperation("/gmail/v1/users/me/profile")).toThrow(/send-only/);
  });
  it.each(["/gmail/v1/users/me/messages", "/gmail/v1/users/me/messages?q=from:buyer", "/gmail/v1/users/me/threads", "/gmail/v1/users/me/drafts", "/gmail/v1/users/me/labels", "/gmail/v1/users/me/history", "/gmail/v1/users/me/messages/id/modify", "/gmail/v1/users/me/messages/id/trash"])("denies mailbox operation %s even with old grants", (path) => {
    expect(() => assertGmailOperation(path)).toThrow(/send-only/);
    expect(() => assertGmailOperation(path, "POST")).toThrow(/send-only/);
    expect(() => assertGmailOperation(path, "DELETE")).toThrow(/send-only/);
  });
  it("requires verified basic Google identity, not user-supplied sender", () => {
    expect(verifiedGoogleEmail({ email: "OWNER@EXAMPLE.COM", verified_email: true })).toBe("owner@example.com");
    expect(() => verifiedGoogleEmail({ email: "x@example.com", verified_email: false })).toThrow(/verified/);
    expect(() => verifiedGoogleEmail({ emailAddress: "x@example.com" })).toThrow(/verified/);
  });
  it("uses only the connected sender/reply address and strips contextual keys", () => {
    const message = { to: ["buyer@example.com"], subject: "PDF", text: "Review", from: "spoof@example.com", replyTo: "other@example.com", inReplyTo: "thread", idempotencyKey: "first-confirmation", companyId: "tenant-a" };
    const result = gmailSenderMessage(message, "roofer@example.com");
    expect(result.from).toBe("roofer@example.com"); expect(result.replyTo).toBe("roofer@example.com");
    expect(result).not.toHaveProperty("inReplyTo"); expect(result).not.toHaveProperty("idempotencyKey");
    const nextMessage = { ...message, idempotencyKey: "second-confirmation" };
    expect(gmailSenderMessage(nextMessage, "roofer@example.com")).toEqual(result);
  });
  it.each([{ replyToProviderId: "message" }, { threadId: "thread" }, { inReplyTo: "header" }])("rejects Gmail replies %j", (input) => {
    expect(() => assertGmailNewMessage(input)).toThrow(/Reply in Gmail/);
  });
  it("builds an RFC MIME PDF send without reply/thread headers", () => {
    const message = gmailSenderMessage({ to: ["buyer@example.com"], subject: "Estimate ✓", text: "Please review", attachments: [{ name: "estimate.pdf", type: "application/pdf", base64: "JVBERi0xLjQ=" }] }, "roofer@example.com");
    const raw = buildGmailRaw(message, "GMAIL_TEST");
    const mime = new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));
    expect(mime).toContain("From: roofer@example.com"); expect(mime).toContain("Reply-To: roofer@example.com");
    expect(mime).toContain("Content-Type: application/pdf"); expect(mime).toContain('filename="estimate.pdf"');
    expect(mime).not.toContain("In-Reply-To:"); expect(mime).not.toContain("References:");
  });
});