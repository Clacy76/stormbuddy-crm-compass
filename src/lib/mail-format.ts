// Pure helpers for personal Gmail / Outlook email. No secrets; safe anywhere.
export const MAIL_CONNECTORS = ["google_mail", "microsoft_outlook"] as const;
export type MailConnector = (typeof MAIL_CONNECTORS)[number];
export const MAIL_LABEL: Record<MailConnector, string> = { google_mail: "Gmail / Google Workspace", microsoft_outlook: "Outlook / Microsoft 365" };
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // total, before encoding
export const GOOGLE_APP_USER_CALLBACK = "https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/callback";
// Basic email identity verifies From without reading Gmail's mailbox profile.
// No name/avatar/openid scope is needed for the v2 userinfo email response.
export const GOOGLE_MAIL_SCOPES = [
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/userinfo.email",
] as const;

/** Turns OAuth/provider failures into safe, actionable guidance without echoing gateway responses. */
export function mailConnectError(connector: MailConnector, failure: unknown) {
  const raw = failure instanceof Error ? failure.message : String(failure ?? "Connection failed");
  const code = raw.replace(/^MAIL_OAUTH:/, "").toLowerCase();
  // Short provider reason codes only; never descriptions, tokens or addresses.
  const reason = raw.startsWith("MAIL_OAUTH:") && /^[a-z0-9_.-]{2,60}$/.test(code) ? ` Reason reported: ${code}.` : "";
  if (raw.includes("lasting access") || raw.includes("offline access")) return raw;
  if (raw.startsWith("MAIL_PROFILE:")) return connector === "google_mail"
    ? "Google authorized the account, but StormBuddy could not verify its sending address. Nothing was saved. Reconnect after the owner confirms Google account identity access and send-only approval."
    : "Microsoft authorized the account, but StormBuddy could not verify the Outlook profile. Nothing was saved. Reconnect after the Microsoft app owner confirms delegated User.Read permission and Microsoft Graph access.";
  if (connector === "google_mail") {
    if (code.includes("redirect_uri_mismatch")) return `Google's OAuth client does not recognize its callback. The Google Cloud project owner must register exactly ${GOOGLE_APP_USER_CALLBACK}; do not substitute a StormBuddy domain.`;
    if (code.includes("invalid_scope")) return "Google rejected send-only or account-address permission. The app owner must review Google setup. Storm Buddy has not connected or read the mailbox.";
    if (code.includes("access_denied")) return "Google denied this account before connection. The owner must confirm Storm Buddy's linked Google app is verified for send-only permissions and account identity, is in Production, and allows this account. Previous approval is not proof of the new permissions. No mailbox was connected.";
    if (code.includes("unverified_app")) return "Google reports that this app's verification is incomplete. The Google Cloud project owner must complete Google's Gmail API verification; do not bypass the warning. No mailbox was connected.";
    if (code.includes("verification") || code.includes("testing")) return "Google blocked this connection because its audience or Gmail verification is incomplete. The Google Cloud project owner must review Testing/Test users or publish and verify the app. No mailbox was connected.";
    if (code.includes("closed before finishing")) return `${raw} If Google showed “Access blocked” or “Access unavailable” (even if it names lovable.dev, the secure callback address), Storm Buddy's own Google app has not allowed the account you chose yet; use the Google setup help below before reconnecting. If your business address is on Microsoft 365, use Connect Outlook instead.`;
    return `Google could not connect this mailbox, and nothing was saved.${reason} The Google Cloud project owner may need to correct the app's audience, Gmail verification or client secret.`;
  }
  if (code.includes("redirect_uri_mismatch")) return `Microsoft's OAuth app does not recognize its callback. The Microsoft app owner must register exactly ${GOOGLE_APP_USER_CALLBACK}; do not substitute a StormBuddy domain.`;
  if (code.includes("invalid_scope")) return "Microsoft rejected the requested permissions. The Microsoft app owner must confirm delegated openid, profile, email, offline_access, User.Read, Mail.Read, and Mail.Send. No mailbox was connected.";
  if (code.includes("access_denied")) return "Microsoft denied this account before connection. Confirm the app supports this work, school, or personal account and whether the organization requires administrator consent. No mailbox was connected.";
  if (code.includes("aadsts50194")) return "Microsoft reports that this app is configured for a single organization. The Microsoft app owner must either set the connector's exact tenant ID or enable multi-tenant and personal accounts as intended. No mailbox was connected.";
  return `Microsoft could not connect this mailbox, and nothing was saved.${reason} Ask the account owner to check the Microsoft OAuth app, supported account types, callback, and delegated permissions before trying again.`;
}

/** Safe send/sync/connection-check errors. Raw gateway/provider bodies remain server-side. */
export function mailProviderError(connector: MailConnector, status: number, body: string, action = "complete the mailbox request") {
  const provider = connector === "google_mail" ? "Gmail" : "Outlook";
  const detail = body.toLowerCase();
  if (status === 400 && connector === "google_mail") return `Gmail rejected the message format (400). Check recipients and attachments, then try again. Nothing was reported as sent.`;
  if (status === 401) return `${provider} could not ${action} (401): the connection was not authorized. Check the connection in Email settings; no success was recorded.`;
  if (status === 403 && detail.includes("insufficient") && detail.includes("scope")) return `${provider} denied the request (403) because the grant lacks a required permission. Review the OAuth app permissions, then reconnect; no success was recorded.`;
  if (status === 403 && connector === "google_mail") return "Gmail denied the request (403). Confirm the account is an approved tester while the OAuth app is in Testing and that Gmail API access is enabled; no success was recorded.";
  if (status === 403) return "Outlook denied the request (403). Review the Microsoft OAuth permissions and tenant admin consent, then reconnect; no success was recorded.";
  if (status === 429) return `${provider} could not ${action} (429): its rate limit was reached. Wait before retrying; no success was recorded.`;
  if (status >= 500) return `${provider} could not ${action} (${status}) because of a provider or connection service failure. Try again later; no success was recorded.`;
  return `${provider} could not ${action} (${status}). Review the mailbox connection and try again; no success was recorded.`;
}

/** Gmail must return its message id before the UI may call a send accepted. */
export function gmailSendReceipt(payload: unknown): { id: string; threadId: string | null } {
  const body = payload && typeof payload === "object" ? payload as { id?: unknown; threadId?: unknown } : {};
  if (typeof body.id !== "string" || !body.id) throw new Error("Gmail returned no message receipt. Delivery is unconfirmed; check Gmail Sent before retrying. No sent success was recorded in StormBuddy.");
  return { id: body.id, threadId: typeof body.threadId === "string" && body.threadId ? body.threadId : null };
}

export interface MailAttachment { name: string; type: string; base64: string }
export interface OutgoingMail { from?: string; replyTo?: string; to: string[]; cc?: string[]; subject: string; text: string; signature?: string; attachments?: MailAttachment[]; inReplyTo?: string }

const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
export const isEmail = (s: string) => EMAIL_RE.test(s.trim());
export const isMailConnector = (s: unknown): s is MailConnector => typeof s === "string" && (MAIL_CONNECTORS as readonly string[]).includes(s);

export function attachmentBytes(a: MailAttachment[]) {
  return a.reduce((n, x) => n + Math.floor((x.base64.replace(/=+$/, "").length * 3) / 4), 0);
}

/** Validates and normalizes an outgoing message; throws a readable error. */
export function validateOutgoing(m: OutgoingMail): OutgoingMail {
  const to = m.to.map((s) => s.trim()).filter(Boolean);
  const cc = (m.cc ?? []).map((s) => s.trim()).filter(Boolean);
  if (!to.length) throw new Error("Add at least one recipient.");
  const bad = [...to, ...cc].find((s) => !isEmail(s));
  if (bad) throw new Error(`"${bad}" is not a valid email address.`);
  if (to.length + cc.length > 50) throw new Error("Too many recipients (50 max).");
  const subject = m.subject.replace(/[\r\n]+/g, " ").trim();
  if (!subject) throw new Error("Add a subject.");
  if (subject.length > 300) throw new Error("Subject is too long.");
  if (m.text.length > 100_000) throw new Error("Message is too long.");
  const attachments = m.attachments ?? [];
  if (attachments.length > 10) throw new Error("Attach up to 10 files.");
  if (attachmentBytes(attachments) > MAX_ATTACHMENT_BYTES) throw new Error("Attachments are larger than 10 MB in total.");
  for (const a of attachments) if (!/^[A-Za-z0-9+/]*={0,2}$/.test(a.base64)) throw new Error(`Attachment "${a.name}" could not be read.`);
  for (const a of attachments) if (a.type && !/^[\w.+-]+\/[\w.+-]+$/.test(a.type)) throw new Error("Attachment type is invalid.");
  if (m.replyTo && !isEmail(m.replyTo)) throw new Error("Reply address is invalid.");
  if (m.from && /[\r\n]/.test(m.from)) throw new Error("Sender is invalid.");
  if (m.inReplyTo && /[\r\n]/.test(m.inReplyTo)) throw new Error("Reply reference is invalid.");
  return { ...m, to, cc, subject, attachments };
}

export const bodyWithSignature = (text: string, signature?: string) => (signature?.trim() ? `${text}\n\n-- \n${signature.trim()}` : text);

const utf8b64 = (s: string) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(""));
export const encodeHeader = (v: string) => (/^[\x20-\x7E]*$/.test(v) ? v : `=?UTF-8?B?${utf8b64(v)}?=`);
const safeName = (n: string) => n.replace(/["\r\n\\]/g, "_").slice(0, 150) || "attachment";
const wrap76 = (s: string) => s.replace(/.{1,76}/g, "$&\r\n").trimEnd();

/** RFC 2822 message with attachments as raw text (CRLF line endings). */
export function buildMimeMessage(m: OutgoingMail, boundary = `sb_${Math.random().toString(36).slice(2)}`, extraHeaders: string[] = []): string {
  const head = [
    ...extraHeaders,
    ...(m.from ? [`From: ${m.from}`] : []),
    `To: ${m.to.join(", ")}`,
    ...(m.cc?.length ? [`Cc: ${m.cc.join(", ")}`] : []),
    ...(m.replyTo ? [`Reply-To: ${m.replyTo}`] : []),
    `Subject: ${encodeHeader(m.subject)}`,
    ...(m.inReplyTo ? [`In-Reply-To: ${m.inReplyTo}`, `References: ${m.inReplyTo}`] : []),
    "MIME-Version: 1.0",
  ];
  const text = wrap76(utf8b64(bodyWithSignature(m.text, m.signature)));
  if (!m.attachments?.length) {
    return [...head, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", text].join("\r\n");
  }
  const parts = [`--${boundary}`, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", text];
  for (const a of m.attachments) {
    const name = encodeHeader(safeName(a.name));
    parts.push(`--${boundary}`, `Content-Type: ${a.type || "application/octet-stream"}; name="${name}"`, `Content-Disposition: attachment; filename="${name}"`, "Content-Transfer-Encoding: base64", "", wrap76(a.base64));
  }
  parts.push(`--${boundary}--`);
  return [...head, `Content-Type: multipart/mixed; boundary="${boundary}"`, "", ...parts].join("\r\n");
}

/** The same message, base64url encoded for Gmail's send endpoint. */
export function buildGmailRaw(m: OutgoingMail, boundary?: string): string {
  return utf8b64(buildMimeMessage(m, boundary)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Microsoft Graph sendMail payload. */
export function buildGraphMessage(m: OutgoingMail) {
  const rcpt = (a: string) => ({ emailAddress: { address: a } });
  const sender = m.from?.match(/^(.+) <([^>]+)>$/);
  return {
    message: {
      ...(sender?.[1] && sender[2] ? { from: { emailAddress: { name: sender[1].replace(/^"|"$/g, ""), address: sender[2] } } } : {}),
      subject: m.subject,
      body: { contentType: "Text", content: bodyWithSignature(m.text, m.signature) },
      toRecipients: m.to.map(rcpt),
      ccRecipients: (m.cc ?? []).map(rcpt),
      ...(m.replyTo ? { replyTo: [rcpt(m.replyTo)] } : {}),
      attachments: (m.attachments ?? []).map((a) => ({ "@odata.type": "#microsoft.graph.fileAttachment", name: safeName(a.name), contentType: a.type || "application/octet-stream", contentBytes: a.base64 })),
    },
    saveToSentItems: true,
  };
}

/** Pulls bare addresses out of a header like `Jane <j@x.com>, b@y.com`. */
export function extractAddresses(header: string | null | undefined): string[] {
  if (!header) return [];
  return Array.from(header.matchAll(/[^\s<>,;"]+@[^\s<>,;"]+/g), (x) => x[0].toLowerCase());
}

/** A message involves a customer when the customer's address appears in from/to. */
export function involvesAddress(msg: { from_addr?: string | null; to_addrs?: string | null }, email: string) {
  const e = email.trim().toLowerCase();
  return !!e && [...extractAddresses(msg.from_addr), ...extractAddresses(msg.to_addrs)].includes(e);
}

/** Only the mailbox owner may change sharing, and sharing requires a lead. */
export function canChangeSharing(msg: { user_id: string }, userId: string, share: boolean, leadId: string | null) {
  return msg.user_id === userId && (!share || !!leadId);
}
