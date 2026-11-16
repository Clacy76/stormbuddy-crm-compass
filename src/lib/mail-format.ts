// Pure helpers for personal Gmail / Outlook email. No secrets; safe anywhere.
export const MAIL_CONNECTORS = ["google_mail", "microsoft_outlook"] as const;
export type MailConnector = (typeof MAIL_CONNECTORS)[number];
export const MAIL_LABEL: Record<MailConnector, string> = { google_mail: "Gmail / Google Workspace", microsoft_outlook: "Outlook / Microsoft 365" };
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // total, before encoding

export interface MailAttachment { name: string; type: string; base64: string }
export interface OutgoingMail { from?: string; to: string[]; cc?: string[]; subject: string; text: string; signature?: string; attachments?: MailAttachment[]; inReplyTo?: string }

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
  return { ...m, to, cc, subject, attachments };
}

export const bodyWithSignature = (text: string, signature?: string) => (signature?.trim() ? `${text}\n\n-- \n${signature.trim()}` : text);

const utf8b64 = (s: string) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(""));
export const encodeHeader = (v: string) => (/^[\x20-\x7E]*$/.test(v) ? v : `=?UTF-8?B?${utf8b64(v)}?=`);
const safeName = (n: string) => n.replace(/["\r\n\\]/g, "_").slice(0, 150) || "attachment";
const wrap76 = (s: string) => s.replace(/.{1,76}/g, "$&\r\n").trimEnd();

/** RFC 2822 message with attachments, base64url encoded for Gmail's send endpoint. */
export function buildGmailRaw(m: OutgoingMail, boundary = `sb_${Math.random().toString(36).slice(2)}`): string {
  const head = [
    ...(m.from ? [`From: ${m.from}`] : []),
    `To: ${m.to.join(", ")}`,
    ...(m.cc?.length ? [`Cc: ${m.cc.join(", ")}`] : []),
    `Subject: ${encodeHeader(m.subject)}`,
    ...(m.inReplyTo ? [`In-Reply-To: ${m.inReplyTo}`, `References: ${m.inReplyTo}`] : []),
    "MIME-Version: 1.0",
  ];
  const text = wrap76(utf8b64(bodyWithSignature(m.text, m.signature)));
  let msg: string;
  if (!m.attachments?.length) {
    msg = [...head, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", text].join("\r\n");
  } else {
    const parts = [`--${boundary}`, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", text];
    for (const a of m.attachments) {
      const name = encodeHeader(safeName(a.name));
      parts.push(`--${boundary}`, `Content-Type: ${a.type || "application/octet-stream"}; name="${name}"`, `Content-Disposition: attachment; filename="${name}"`, "Content-Transfer-Encoding: base64", "", wrap76(a.base64));
    }
    parts.push(`--${boundary}--`);
    msg = [...head, `Content-Type: multipart/mixed; boundary="${boundary}"`, "", ...parts].join("\r\n");
  }
  return utf8b64(msg).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Microsoft Graph sendMail payload. */
export function buildGraphMessage(m: OutgoingMail) {
  const rcpt = (a: string) => ({ emailAddress: { address: a } });
  return {
    message: {
      subject: m.subject,
      body: { contentType: "Text", content: bodyWithSignature(m.text, m.signature) },
      toRecipients: m.to.map(rcpt),
      ccRecipients: (m.cc ?? []).map(rcpt),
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
