// Pure rules for the company (tenant) email sender. No secrets; safe anywhere.
import { encodeHeader, GOOGLE_MAIL_SCOPES, isEmail, validateOutgoing, type MailConnector, type OutgoingMail } from "./mail-format";

export type CompanyMailProvider = "smtp" | MailConnector;
export type LeadMailSender = "company" | MailConnector;
/** A tested company sender leads; personal mail remains the fallback and an explicit alternative. */
export function defaultLeadMailSender(companyReady: boolean, personal: readonly MailConnector[]): LeadMailSender | null {
  return companyReady ? "company" : personal[0] ?? null;
}
export const COMPANY_MAIL_LABEL: Record<CompanyMailProvider, string> = {
  smtp: "Company mail server (SMTP)",
  google_mail: "Gmail / Google Workspace",
  microsoft_outlook: "Outlook / Microsoft 365",
};
export const COMPANY_MAIL_MANAGER_ROLES = ["owner", "admin"];
/** Sending and the mailbox's own address only: the company mailbox is never read, searched or synced. */
export const COMPANY_MAIL_SCOPES: Record<MailConnector, string[]> = {
  google_mail: [...GOOGLE_MAIL_SCOPES],
  microsoft_outlook: ["openid", "profile", "email", "offline_access", "User.Read", "Mail.Send"],
};
export const isCompanyMailConnector = (value: unknown): value is MailConnector => value === "google_mail" || value === "microsoft_outlook";
/** Port 25 is not offered: it carries no sign-in protection and is blocked by the hosting network. */
export const SMTP_PORTS = [465, 587, 2525] as const;
export type SmtpSecurity = "tls" | "starttls";
export interface SmtpSettings { host: string; port: number; security: SmtpSecurity; username: string; fromEmail: string }

const HOST_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const PRIVATE_SUFFIXES = [".local", ".localhost", ".internal", ".lan", ".home", ".corp", ".test", ".invalid", ".example", ".arpa", ".onion"];

/** Only public mail-server names: no IP addresses, single-label or private-network names. */
export function cleanSmtpHost(raw: unknown): string {
  const host = String(raw ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!HOST_RE.test(host) || PRIVATE_SUFFIXES.some((suffix) => host.endsWith(suffix))) throw new Error("Enter your mail server's public name, such as smtp.yourcompany.com. Numeric addresses and private network names are not accepted.");
  return host;
}

export function cleanSmtpSettings(input: { host?: unknown; port?: unknown; security?: unknown; username?: unknown; fromEmail?: unknown }): SmtpSettings {
  const host = cleanSmtpHost(input.host);
  const port = Number(input.port);
  if (!(SMTP_PORTS as readonly number[]).includes(port)) throw new Error(`Choose port ${SMTP_PORTS.join(", ")}. Port 25 is not supported.`);
  const security: SmtpSecurity = port === 465 ? "tls" : "starttls";
  if (input.security && input.security !== security) throw new Error(port === 465 ? "Port 465 uses SSL/TLS." : `Port ${port} uses STARTTLS.`);
  const username = String(input.username ?? "").trim();
  if (!username || username.length > 320 || /[\r\n\0]/.test(username)) throw new Error("Enter the mail server username.");
  const fromEmail = String(input.fromEmail ?? "").trim().toLowerCase();
  if (!isEmail(fromEmail) || fromEmail.length > 320) throw new Error("Enter the company address customers should see, such as office@yourcompany.com.");
  return { host, port, security, username, fromEmail };
}

export function cleanSmtpPassword(raw: unknown): string {
  const password = String(raw ?? "");
  if (!password || password.length > 1024 || /[\r\n\0]/.test(password)) throw new Error("Enter the mail server password or app password.");
  return password;
}

/** RFC 5322 From with the company name; non-ASCII names are header-encoded. */
export function companyFromHeader(companyName: string, email: string) {
  const name = companyName.replace(/[\r\n"\\<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 150);
  if (!name) return email;
  return `${/^[\x20-\x7E]*$/.test(name) ? `"${name}"` : encodeHeader(name)} <${email}>`;
}

/**
 * The message a company sender delivers: caller-supplied From, Reply-To and
 * thread references are dropped; replies go to the company address.
 */
export function companyOutgoing(message: OutgoingMail, companyName: string, email: string, style: "mime" | "graph" = "mime"): OutgoingMail {
  if (!isEmail(email)) throw new Error("The company sending address is not valid. Ask a company owner to set it up again.");
  const plainName = companyName.replace(/[\r\n"\\<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 150);
  return validateOutgoing({
    to: message.to, subject: message.subject, text: message.text,
    ...(message.cc ? { cc: message.cc } : {}),
    ...(message.attachments ? { attachments: message.attachments } : {}),
    from: style === "graph" ? (plainName ? `${plainName} <${email}>` : email) : companyFromHeader(companyName, email),
    replyTo: email,
  });
}

export function smtpMessageId(fromEmail: string, unique: string) {
  const domain = fromEmail.split("@")[1] ?? "localhost";
  return `<${unique.replace(/[^A-Za-z0-9-]/g, "")}@${domain}>`;
}

export function smtpDate(at: Date) { return at.toUTCString().replace(/GMT$/, "+0000"); }

export interface CompanyMailRow {
  company_id: string; provider: string; from_email: string;
  smtp_host: string | null; smtp_port: number | null; smtp_security: string | null; smtp_username: string | null;
  smtp_password_ciphertext: string | null; connection_key_ciphertext: string | null; reconnect_required: boolean;
  verified_at: string | null; last_error: string | null; updated_at: string;
}
export const isCompanyMailProvider = (value: unknown): value is CompanyMailProvider => value === "smtp" || value === "google_mail" || value === "microsoft_outlook";

/** Whether staff may send from the company's one sending account right now, and why not. */
export function companyMailState(row: CompanyMailRow | null): { ready: boolean; reason: string | null } {
  if (!row || !isCompanyMailProvider(row.provider)) return { ready: false, reason: "No company email is set up yet. A company owner or admin can add it in Email settings." };
  if (!isEmail(row.from_email)) return { ready: false, reason: "The company sending address is not valid. A company owner or admin must set it up again." };
  if (row.provider === "smtp") {
    if (!row.smtp_host || !row.smtp_port || !row.smtp_username || !row.smtp_password_ciphertext) return { ready: false, reason: "The company mail server settings are incomplete." };
  } else {
    // Only a connection authorized for the company counts; a person's own mailbox connection is never used here.
    if (!row.connection_key_ciphertext) return { ready: false, reason: "The company mailbox is not connected. A company owner or admin must connect it in Email settings." };
    if (row.reconnect_required) return { ready: false, reason: "The company mailbox needs to be reconnected. A company owner or admin can do this in Email settings." };
  }
  if (!row.verified_at) return { ready: false, reason: "The company email has not passed a test yet. A company owner or admin must send a test email first." };
  return { ready: true, reason: null };
}

export interface PublicCompanyMail {
  provider: CompanyMailProvider; fromEmail: string; verifiedAt: string | null; lastError: string | null; updatedAt: string;
  host: string | null; port: number | null; security: string | null; username: string | null; hasPassword: boolean; reconnectRequired: boolean;
}
/** Never includes the password or its ciphertext; server details only for managers. */
export function publicCompanyMail(row: CompanyMailRow, forManager: boolean): PublicCompanyMail | null {
  if (!isCompanyMailProvider(row.provider)) return null;
  const smtp = forManager && row.provider === "smtp";
  return {
    provider: row.provider, fromEmail: row.from_email, verifiedAt: row.verified_at, lastError: forManager ? row.last_error : null, updatedAt: row.updated_at,
    host: smtp ? row.smtp_host : null, port: smtp ? row.smtp_port : null, security: smtp ? row.smtp_security : null, username: smtp ? row.smtp_username : null,
    hasPassword: row.provider === "smtp" && !!row.smtp_password_ciphertext,
    reconnectRequired: row.provider !== "smtp" && row.reconnect_required,
  };
}
