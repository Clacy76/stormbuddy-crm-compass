import { describe, expect, it } from "vitest";
import { cleanSmtpHost, cleanSmtpPassword, cleanSmtpSettings, companyFromHeader, companyMailState, companyOutgoing, publicCompanyMail, type CompanyMailRow } from "./company-mail";

const row = (patch: Partial<CompanyMailRow> = {}): CompanyMailRow => ({
  company_id: "company-a", provider: "smtp", from_email: "office@roofco.example.com", smtp_host: "smtp.roofco.example.com", smtp_port: 587, smtp_security: "starttls",
  smtp_username: "office", smtp_password_ciphertext: "ciphertext", mailbox_user_id: null, verified_at: "2026-12-23T09:00:00Z", last_error: null, updated_at: "2026-12-23T09:00:00Z", ...patch,
});
const good = { host: "SMTP.RoofCo.com.", port: 587, username: " office ", fromEmail: " Office@RoofCo.com " };

describe("company mail server settings", () => {
  it("normalizes a public server name and pairs the port with its security type", () => {
    expect(cleanSmtpSettings(good)).toEqual({ host: "smtp.roofco.com", port: 587, security: "starttls", username: "office", fromEmail: "office@roofco.com" });
    expect(cleanSmtpSettings({ ...good, port: 465 }).security).toBe("tls");
    expect(() => cleanSmtpSettings({ ...good, port: 465, security: "starttls" })).toThrow(/465/);
  });
  it("refuses port 25 and other ports", () => {
    for (const port of [25, 22, 80, 0]) expect(() => cleanSmtpSettings({ ...good, port })).toThrow(/port/i);
  });
  it("refuses numeric, single-label and private-network server names", () => {
    for (const host of ["127.0.0.1", "10.0.0.5", "localhost", "mailserver", "db.internal", "printer.local", "[::1]", "smtp.roofco.com:587", "smtp.roofco.com/x", ""]) expect(() => cleanSmtpHost(host)).toThrow();
  });
  it("refuses header injection in the username, password and sending address", () => {
    expect(() => cleanSmtpSettings({ ...good, username: "office\r\nRCPT TO:<x@y.com>" })).toThrow();
    expect(() => cleanSmtpSettings({ ...good, fromEmail: "not-an-address" })).toThrow();
    expect(() => cleanSmtpPassword("secret\r\nQUIT")).toThrow();
    expect(() => cleanSmtpPassword("")).toThrow();
  });
});

describe("company sender message", () => {
  it("always sends from and replies to the company address, dropping caller-supplied senders", () => {
    const out = companyOutgoing({ to: ["buyer@example.com"], subject: "Invoice", text: "Attached", from: "ceo@other.com", replyTo: "thief@other.com", inReplyTo: "<x@y>" }, "Roof Co", "office@roofco.com");
    expect(out.from).toBe('"Roof Co" <office@roofco.com>');
    expect(out.replyTo).toBe("office@roofco.com");
    expect(out).not.toHaveProperty("inReplyTo");
  });
  it("keeps quotes and line breaks out of the display name and encodes non-ASCII names", () => {
    expect(companyFromHeader('Roof "Co"\r\nBcc: x@y.com', "office@roofco.com")).toBe('"Roof Co Bcc: x@y.com" <office@roofco.com>');
    expect(companyFromHeader("Dächer GmbH", "office@roofco.com")).toMatch(/^=\?UTF-8\?B\?.+\?= <office@roofco\.com>$/);
  });
});

describe("company sender readiness", () => {
  it("is ready only for a complete mail server that passed a test", () => {
    expect(companyMailState(row())).toEqual({ ready: true, reason: null });
    expect(companyMailState(null).ready).toBe(false);
    expect(companyMailState(row({ verified_at: null }))).toMatchObject({ ready: false, reason: expect.stringMatching(/test/) });
    expect(companyMailState(row({ smtp_password_ciphertext: null })).ready).toBe(false);
  });
  it("never treats a shared Gmail or Outlook mailbox as the company sender", () => {
    expect(companyMailState(row({ provider: "google_mail", mailbox_user_id: "owner" })).ready).toBe(false);
    expect(companyMailState(row({ provider: "microsoft_outlook", mailbox_user_id: "owner" })).ready).toBe(false);
  });
  it("never exposes the password, and hides server details from non-managers", () => {
    expect(JSON.stringify(publicCompanyMail(row(), true))).not.toContain("ciphertext");
    expect(publicCompanyMail(row({ last_error: "refused" }), false)).toMatchObject({ fromEmail: "office@roofco.example.com", host: null, username: null, lastError: null, hasPassword: true });
  });
});
