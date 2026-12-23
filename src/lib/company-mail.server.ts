// Company (tenant) email sender: storage and the single delivery boundary.
// Callers must authorize the person and the record before using these helpers.
import { buildMimeMessage, type OutgoingMail } from "./mail-format";
import type { ProviderReceipt } from "./proposal-delivery";
import { companyMailState, companyOutgoing, smtpDate, smtpMessageId, type CompanyMailRow, type SmtpSecurity } from "./company-mail";

const COLUMNS = "company_id,provider,from_email,smtp_host,smtp_port,smtp_security,smtp_username,smtp_password_ciphertext,mailbox_user_id,verified_at,last_error,updated_at";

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

export async function saveCompanyMail(row: Omit<CompanyMailRow, "updated_at" | "last_error"> & { updated_by: string }) {
  const db = await admin();
  const { error } = await db.from("company_mail_accounts").upsert({ ...row, last_error: null, updated_at: new Date().toISOString() }, { onConflict: "company_id" });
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

/** One provider call from the company address. Never retries. */
export async function deliverCompanyMail(row: CompanyMailRow, companyName: string, message: OutgoingMail): Promise<ProviderReceipt> {
  if (row.provider !== "smtp") throw Object.assign(new Error("The company mail server is not set up."), { providerStatus: 412 });
  const { decryptConnectionKey } = await import("./connectionKeyCrypto.server");
  const { smtpSend } = await import("./smtp.server");
  const out = companyOutgoing(message, companyName, row.from_email);
  const id = smtpMessageId(row.from_email, crypto.randomUUID());
  const data = buildMimeMessage(out, undefined, [`Date: ${smtpDate(new Date())}`, `Message-ID: ${id}`]);
  await smtpSend({ host: row.smtp_host ?? "", port: row.smtp_port ?? 0, security: (row.smtp_security ?? "starttls") as SmtpSecurity, username: row.smtp_username ?? "", password: decryptConnectionKey(row.smtp_password_ciphertext ?? "") }, { from: row.from_email, to: [...out.to, ...(out.cc ?? [])] }, data);
  return { providerMessageId: id, providerOutcome: "smtp_accepted" };
}
