import { describe, expect, it } from "vitest";
import { buildGmailRaw, buildGraphMessage, canChangeSharing, encodeHeader, gmailSendReceipt, GOOGLE_APP_USER_CALLBACK, GOOGLE_MAIL_SCOPES, involvesAddress, mailConnectError, mailProviderError, validateOutgoing, MAX_ATTACHMENT_BYTES } from "./mail-format";

const dec = (raw: string) => new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

describe("mail format", () => {
  it("requests exactly Gmail send and necessary verified-email identity", () => {
    expect(GOOGLE_MAIL_SCOPES).toEqual([
      "https://www.googleapis.com/auth/gmail.send",
      "https://www.googleapis.com/auth/userinfo.email",
    ]);
  });
  it("does not request unused identity or broader mailbox permissions", () => {
    expect(GOOGLE_MAIL_SCOPES).not.toContain("https://www.googleapis.com/auth/gmail.readonly");
    expect(GOOGLE_MAIL_SCOPES).not.toContain("https://www.googleapis.com/auth/gmail.compose");
    expect(GOOGLE_MAIL_SCOPES).not.toContain("https://www.googleapis.com/auth/userinfo.profile");
    expect(GOOGLE_MAIL_SCOPES).not.toContain("https://www.googleapis.com/auth/gmail.modify");
    expect(GOOGLE_MAIL_SCOPES).not.toContain("https://mail.google.com/");
  });
  it("checks the cleared client and audience without demanding duplicate verification", () => {
    const message = mailConnectError("google_mail", new Error("MAIL_OAUTH:access_denied"));
    expect(message).toContain("send-only");
    expect(message).toContain("Production");
    expect(message).toContain("verified");
    expect(message).toContain("No mailbox was connected");
  });
  it("distinguishes an unverified-app response from a callback mismatch", () => {
    const unverified = mailConnectError("google_mail", new Error("unverified_app"));
    expect(unverified).toContain("verification is incomplete");
    expect(unverified).toContain("do not bypass the warning");
    expect(unverified).not.toContain("approved tester");
    const callback = mailConnectError("google_mail", new Error("MAIL_OAUTH:redirect_uri_mismatch"));
    expect(callback).toContain(GOOGLE_APP_USER_CALLBACK);
    expect(callback).toContain("do not substitute a StormBuddy domain");
  });
  it("does not echo raw OAuth gateway responses into the UI", () => {
    const message = mailConnectError("google_mail", new Error("App User OAuth start failed (500): private-provider-response"));
    expect(message).not.toContain("private-provider-response");
    expect(message).toContain("nothing was saved");
  });
  it("keeps profile verification and offline-access failures honest", () => {
    expect(mailConnectError("google_mail", new Error("MAIL_PROFILE: failed"))).toContain("Nothing was saved");
    expect(mailConnectError("google_mail", new Error("The mailbox owner's settings don't allow lasting access"))).toContain("lasting access");
  });
  it("requires a Gmail provider receipt before reporting an accepted send", () => {
    expect(gmailSendReceipt({ id: "gmail-1", threadId: "thread-1" })).toEqual({ id: "gmail-1", threadId: "thread-1" });
    expect(() => gmailSendReceipt({})).toThrow(/unconfirmed/);
    expect(() => gmailSendReceipt(null)).toThrow(/No sent success/);
  });
  it("turns provider send failures into safe actionable errors", () => {
    const denied = mailProviderError("google_mail", 403, "private-provider-body");
    expect(denied).toContain("approved tester");
    expect(denied).toContain("no success was recorded");
    expect(denied).not.toContain("private-provider-body");
    expect(mailProviderError("google_mail", 429, "{}")).toContain("rate limit");
    const outlookDenied = mailProviderError("microsoft_outlook", 403, "{}");
    expect(outlookDenied).toContain("tenant admin consent");
    expect(outlookDenied).not.toContain("approved tester");
  });
  it("gives Outlook-specific connection and profile guidance without exposing provider responses", () => {
    const denied = mailConnectError("microsoft_outlook", new Error("MAIL_OAUTH:access_denied"));
    expect(denied).toContain("work, school, or personal account");
    expect(denied).toContain("administrator consent");
    expect(denied).toContain("No mailbox was connected");
    const profile = mailConnectError("microsoft_outlook", new Error("MAIL_PROFILE: private-provider-response"));
    expect(profile).toContain("Microsoft authorized");
    expect(profile).toContain("User.Read");
    expect(profile).toContain("Nothing was saved");
    expect(profile).not.toContain("Google");
    expect(profile).not.toContain("private-provider-response");
    const callback = mailConnectError("microsoft_outlook", new Error("MAIL_OAUTH:redirect_uri_mismatch"));
    expect(callback).toContain(GOOGLE_APP_USER_CALLBACK);
    expect(callback).toContain("do not substitute a StormBuddy domain");
  });
  it("rejects missing or invalid recipients", () => {
    expect(() => validateOutgoing({ to: [], subject: "Hi", text: "" })).toThrow(/recipient/);
    expect(() => validateOutgoing({ to: ["nope"], subject: "Hi", text: "" })).toThrow(/valid email/);
  });
  it("rejects attachments over 10 MB total", () => {
    const big = "A".repeat(Math.ceil((MAX_ATTACHMENT_BYTES + 10) * 4 / 3));
    expect(() => validateOutgoing({ to: ["a@b.co"], subject: "Hi", text: "", attachments: [{ name: "x", type: "", base64: big }] })).toThrow(/10 MB/);
  });
  it("strips header injection from subject", () => {
    expect(validateOutgoing({ to: ["a@b.co"], subject: "Hi\r\nBcc: x@y.z", text: "" }).subject).toBe("Hi Bcc: x@y.z");
  });
  it("encodes non-ASCII subjects per RFC 2047", () => {
    expect(encodeHeader("Techo nuevo ✓")).toMatch(/^=\?UTF-8\?B\?/);
    expect(encodeHeader("Plain")).toBe("Plain");
  });
  it("builds Gmail multipart with attachment and reply headers", () => {
    const out = dec(buildGmailRaw({ to: ["a@b.co"], replyTo: "office@company.com", subject: "Quote", text: "See attached", signature: "Curtis", attachments: [{ name: "quote.pdf", type: "application/pdf", base64: "JVBERi0=" }], inReplyTo: "<m1@x>" }, "BND"));
    expect(out).toContain('multipart/mixed; boundary="BND"');
    expect(out).toContain("Reply-To: office@company.com");
    expect(out).toContain('filename="quote.pdf"');
    expect(out).toContain("In-Reply-To: <m1@x>");
    expect(out).toContain("--BND--");
  });
  it("builds Graph payload with signature and attachment", () => {
    const g = buildGraphMessage({ to: ["a@b.co"], replyTo: "office@company.com", subject: "S", text: "Body", signature: "Sig", attachments: [{ name: "a.png", type: "image/png", base64: "AA==" }] });
    expect(g.message.body.content).toBe("Body\n\n-- \nSig");
    expect(g.message.replyToRecipients?.[0]?.emailAddress.address).toBe("office@company.com");
    expect(g.message.attachments[0]?.contentBytes).toBe("AA==");
  });
  it("matches customer address in from/to only", () => {
    expect(involvesAddress({ from_addr: "Jane <JANE@x.com>", to_addrs: "me@y.com" }, "jane@x.com")).toBe(true);
    expect(involvesAddress({ from_addr: "other@x.com", to_addrs: "me@y.com" }, "jane@x.com")).toBe(false);
  });
  it("only owner can share, and sharing needs a lead", () => {
    expect(canChangeSharing({ user_id: "u1" }, "u2", true, "L1")).toBe(false);
    expect(canChangeSharing({ user_id: "u1" }, "u1", true, null)).toBe(false);
    expect(canChangeSharing({ user_id: "u1" }, "u1", true, "L1")).toBe(true);
  });
});
