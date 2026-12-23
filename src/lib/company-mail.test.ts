import { describe, expect, it } from "vitest";
import { COMPANY_MAIL_SCOPES, cleanSmtpHost, cleanSmtpPassword, cleanSmtpSettings, companyFromHeader, companyMailState, companyOutgoing, defaultLeadMailSender, publicCompanyMail, type CompanyMailRow } from "./company-mail";

const row = (patch: Partial<CompanyMailRow> = {}): CompanyMailRow => ({
  company_id: "company-a", provider: "smtp", from_email: "office@roofco.example.com", smtp_host: "smtp.roofco.example.com", smtp_port: 587, smtp_security: "starttls",
  smtp_username: "office", smtp_password_ciphertext: "ciphertext", connection_key_ciphertext: null, reconnect_required: false, verified_at: "2026-12-23T09:00:00Z", last_error: null, updated_at: "2026-12-23T09:00:00Z", ...patch,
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

describe("lead sender default", () => {
  it("chooses a ready company sender ahead of personal mailboxes", () => {
    expect(defaultLeadMailSender(true, ["google_mail", "microsoft_outlook"])).toBe("company");
  });
  it("falls back to the first personal mailbox only when company email is not ready", () => {
    expect(defaultLeadMailSender(false, ["google_mail", "microsoft_outlook"])).toBe("google_mail");
    expect(defaultLeadMailSender(false, [])).toBeNull();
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
  it("accepts a company-owned Gmail or Microsoft mailbox only with its own connection and a passed test", () => {
    const mailbox = { smtp_host: null, smtp_port: null, smtp_security: null, smtp_username: null, smtp_password_ciphertext: null, connection_key_ciphertext: "company-key" };
    for (const provider of ["google_mail", "microsoft_outlook"]) {
      expect(companyMailState(row({ provider, ...mailbox }))).toEqual({ ready: true, reason: null });
      expect(companyMailState(row({ provider, ...mailbox, verified_at: null }))).toMatchObject({ ready: false, reason: expect.stringMatching(/test/) });
      expect(companyMailState(row({ provider, ...mailbox, reconnect_required: true }))).toMatchObject({ ready: false, reason: expect.stringMatching(/reconnect/) });
    }
  });
  it("never treats a mailbox without a company connection as the company sender", () => {
    // A saved mail-server password or an unknown type is not a mailbox connection.
    expect(companyMailState(row({ provider: "google_mail" })).ready).toBe(false);
    expect(companyMailState(row({ provider: "microsoft_outlook", connection_key_ciphertext: null })).ready).toBe(false);
    expect(companyMailState(row({ provider: "yahoo", connection_key_ciphertext: "key" })).ready).toBe(false);
  });
  it("asks the company mailbox for sending and its address only, never inbox access", () => {
    expect(COMPANY_MAIL_SCOPES.google_mail).toEqual(["https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/userinfo.email"]);
    expect(COMPANY_MAIL_SCOPES.microsoft_outlook).toContain("Mail.Send");
    expect(COMPANY_MAIL_SCOPES.microsoft_outlook.some((scope) => /read(?!$)|Mail\.Read|ReadWrite/i.test(scope) && scope !== "User.Read")).toBe(false);
  });
  it("never exposes the password, and hides server details from non-managers", () => {
    expect(JSON.stringify(publicCompanyMail(row({ connection_key_ciphertext: "company-key" }), true))).not.toMatch(/ciphertext|company-key/);
    expect(publicCompanyMail(row({ last_error: "refused" }), false)).toMatchObject({ fromEmail: "office@roofco.example.com", host: null, username: null, lastError: null, hasPassword: true });
  });
});
