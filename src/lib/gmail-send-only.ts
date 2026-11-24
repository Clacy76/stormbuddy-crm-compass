import { isEmail, validateOutgoing, type OutgoingMail } from "./mail-format";

export const GOOGLE_IDENTITY_PATH = "/oauth2/v2/userinfo";
export const GMAIL_SEND_PATH = "/gmail/v1/users/me/messages/send";

/** Deny mailbox reads even if a legacy credential still has broader Google grants. */
export function assertGmailOperation(path: string, method = "GET") {
  if ((path === GOOGLE_IDENTITY_PATH && method === "GET") || (path === GMAIL_SEND_PATH && method === "POST")) return;
  throw new Error("Gmail is send-only. Read and manage email in Gmail; replies arrive there.");
}

export function verifiedGoogleEmail(profile: unknown): string {
  const p = profile as { email?: unknown; verified_email?: unknown } | null;
  if (typeof p?.email !== "string" || !isEmail(p.email) || p.verified_email !== true) throw new Error("MAIL_PROFILE: Google did not return a verified account address. Nothing was saved.");
  return p.email.trim().toLowerCase();
}

/** Never trust caller-supplied From/Reply-To or Gmail thread identifiers. */
export function gmailSenderMessage(message: OutgoingMail, email: string): OutgoingMail {
  if (!isEmail(email)) throw new Error("Reconnect Gmail to verify your sending address.");
  // Whitelist message fields: confirmation keys, company/document references and
  // sharing flags must never affect the content hash or leak into MIME.
  return validateOutgoing({ to: message.to, subject: message.subject, text: message.text,
    ...(message.cc ? { cc: message.cc } : {}),
    ...(message.signature ? { signature: message.signature } : {}),
    ...(message.attachments ? { attachments: message.attachments } : {}),
    from: email, replyTo: email });
}

export function assertGmailNewMessage(input: { replyToProviderId?: string | null; threadId?: string | null; inReplyTo?: string }) {
  if (input.replyToProviderId || input.threadId || input.inReplyTo) throw new Error("Reply in Gmail. Storm Buddy sends new messages only.");
}