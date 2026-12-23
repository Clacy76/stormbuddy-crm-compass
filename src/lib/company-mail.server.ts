// Company (tenant) email sender: storage and the single delivery boundary.
// Callers must authorize the person and the record before using these helpers.
import { buildGmailRaw, buildGraphMessage, buildMimeMessage, gmailSendReceipt, mailProviderError, type MailConnector, type OutgoingMail } from "./mail-format";
import type { ProviderReceipt } from "./proposal-delivery";
import { COMPANY_MAIL_SCOPES, companyMailState, companyOutgoing, isCompanyMailConnector, smtpDate, smtpMessageId, type CompanyMailRow, type SmtpSecurity } from "./company-mail";
import { assertGmailOperation, GMAIL_SEND_PATH } from "./gmail-send-only";

export const MAIL_GATEWAY = "https://connector-gateway.lovable.dev";

const COLUMNS = "company_id,provider,from_email,smtp_host,smtp_port,smtp_security,smtp_username,smtp_password_ciphertext,connection_key_ciphertext,reconnect_required,verified_at,last_error,updated_at";

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

export async function loadCompanyMail(companyId: string): Promise<CompanyMailRow | null> {
  const db = await admin();
  const { data, error } = await db.from("company_mail_accounts").select(COLUMNS).eq("company_id", companyId).maybeSingle();
  if (error) throw new Error("Company email settings could not be read.");
  return data;
}

/** The saved company sender plus whether staff may use it right now. */
export async function resolveCompanyMail(companyId: string) {
  const row = await loadCompanyMail(companyId);
  const state = companyMailState(row);
  return { row, ...state };
}

export async function saveCompanyMail(row: Omit<CompanyMailRow, "updated_at" | "last_error" | "reconnect_required"> & { updated_by: string }) {
  const db = await admin();
  const { error } = await db.from("company_mail_accounts").upsert({ ...row, mailbox_user_id: null, reconnect_required: false, last_error: null, updated_at: new Date().toISOString() }, { onConflict: "company_id" });
  if (error) throw new Error("Company email settings could not be saved.");
}

export async function recordCompanyMailCheck(companyId: string, ok: boolean, problem: string | null) {
  const db = await admin();
  const now = new Date().toISOString();
  const { error } = await db.from("company_mail_accounts").update(ok ? { verified_at: now, last_error: null, updated_at: now } : { last_error: (problem ?? "The test did not succeed.").slice(0, 500), updated_at: now }).eq("company_id", companyId);
  if (error) console.error("Company email check result could not be saved.");
}

export async function removeCompanyMail(companyId: string) {
  const db = await admin();
  const { error } = await db.from("company_mail_accounts").delete().eq("company_id", companyId);
  if (error) throw new Error("Company email could not be removed.");
}

/**
 * The identity the company mailbox connection is bound to. Derived from the
 * company and a server secret, so it is stable, unguessable and never equals a
 * person's user ID: a company connection cannot replace or reuse a personal one.
 */
export async function companyMailPrincipal(companyId: string): Promise<string> {
  const secret = process.env["APP_USER_CONNECTION_KEY_SECRET"];
  if (!secret) throw new Error("Secure connection storage is not available yet.");
  const { createHmac } = await import("node:crypto");
  const hex = createHmac("sha256", Buffer.from(secret, "base64")).update(`company-mail:${companyId}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Revokes the company mailbox connection at the provider side. No-op for a mail server. */
export async function disconnectCompanyConnection(row: CompanyMailRow) {
  if (!isCompanyMailConnector(row.provider) || !row.connection_key_ciphertext) return;
  const { decryptConnectionKey } = await import("./connectionKeyCrypto.server");
  const { disconnectAppUser } = await import("@/integrations/lovable/appUserConnector");
  await disconnectAppUser({ gatewayBaseUrl: MAIL_GATEWAY, connectionAPIKey: decryptConnectionKey(row.connection_key_ciphertext), connectorId: row.provider });
}

async function companyProviderCall(row: CompanyMailRow, connector: MailConnector, path: string, init: RequestInit) {
  if (connector === "google_mail") assertGmailOperation(path, init.method ?? "GET");
  if (!row.connection_key_ciphertext) throw Object.assign(new Error("The company mailbox is not connected."), { providerStatus: 412 });
  const { decryptConnectionKey } = await import("./connectionKeyCrypto.server");
  const { callAsAppUser, appUserReconnectRequired } = await import("@/integrations/lovable/appUserConnector");
  const res = await callAsAppUser({ gatewayBaseUrl: MAIL_GATEWAY, connectionAPIKey: decryptConnectionKey(row.connection_key_ciphertext), connectorId: connector, path, init, requiredScopes: COMPANY_MAIL_SCOPES[connector] });
  if (await appUserReconnectRequired(res)) {
    const db = await admin();
    await db.from("company_mail_accounts").update({ reconnect_required: true }).eq("company_id", row.company_id);
    throw Object.assign(new Error("The company mailbox needs to be reconnected. A company owner or admin can do this in Email settings. Nothing was sent."), { providerStatus: 401 });
  }
  if (!res.ok) {
    const body = await res.text();
    console.error(`Company mail ${connector} ${path} [${res.status}]: ${body.slice(0, 1000)}`);
    throw Object.assign(new Error(mailProviderError(connector, res.status, body, "send the email")), { providerStatus: res.status });
  }
  return res;
}

/** One provider call from the company address. Never retries. */
export async function deliverCompanyMail(row: CompanyMailRow, companyName: string, message: OutgoingMail): Promise<ProviderReceipt> {
  if (row.provider === "google_mail") {
    const out = companyOutgoing(message, companyName, row.from_email);
    const res = await companyProviderCall(row, "google_mail", GMAIL_SEND_PATH, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ raw: buildGmailRaw(out) }) });
    return { providerMessageId: gmailSendReceipt(await res.json()).id, providerOutcome: "gmail_accepted" };
  }
  if (row.provider === "microsoft_outlook") {
    const out = companyOutgoing(message, companyName, row.from_email, "graph");
    await companyProviderCall(row, "microsoft_outlook", "/me/sendMail", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(buildGraphMessage(out)) });
    return { providerMessageId: null, providerOutcome: "outlook_accepted" };
  }
  if (row.provider !== "smtp") throw Object.assign(new Error("Company email is not set up."), { providerStatus: 412 });
  const { decryptConnectionKey } = await import("./connectionKeyCrypto.server");
  const { smtpSend } = await import("./smtp.server");
  const out = companyOutgoing(message, companyName, row.from_email);
  const id = smtpMessageId(row.from_email, crypto.randomUUID());
  const data = buildMimeMessage(out, undefined, [`Date: ${smtpDate(new Date())}`, `Message-ID: ${id}`]);
  await smtpSend({ host: row.smtp_host ?? "", port: row.smtp_port ?? 0, security: (row.smtp_security ?? "starttls") as SmtpSecurity, username: row.smtp_username ?? "", password: decryptConnectionKey(row.smtp_password_ciphertext ?? "") }, { from: row.from_email, to: [...out.to, ...(out.cc ?? [])] }, data);
  return { providerMessageId: id, providerOutcome: "smtp_accepted" };
}
