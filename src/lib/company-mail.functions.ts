import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getRequest } from "@tanstack/react-start/server";
import { COMPANY_MAIL_MANAGER_ROLES, COMPANY_MAIL_SCOPES, cleanSmtpPassword, cleanSmtpSettings, companyFromHeader, isCompanyMailConnector, publicCompanyMail } from "./company-mail";
import { GOOGLE_IDENTITY_PATH, verifiedGoogleEmail } from "./gmail-send-only";
import { isEmail, validateOutgoing, type MailAttachment } from "./mail-format";
import { safeSenderName, settleProviderAttempt } from "./proposal-delivery";

type Ctx = { supabase: any; userId: string };
const companyInput = (input: { companyId: string }) => ({ companyId: String(input.companyId) });
const connectorInput = (input: { companyId: string; connector: string }) => {
  if (!isCompanyMailConnector(input.connector)) throw new Error("Unknown mailbox type.");
  return { companyId: String(input.companyId), connector: input.connector };
};
const clientKey = (connector: "google_mail" | "microsoft_outlook") => process.env[connector === "google_mail" ? "GOOGLE_MAIL_APP_USER_CONNECTOR_CLIENT_API_KEY" : "MICROSOFT_OUTLOOK_APP_USER_CONNECTOR_CLIENT_API_KEY"];

async function isManager(ctx: Ctx, companyId: string) {
  const { data } = await ctx.supabase.rpc("has_company_role", { _company: companyId, _roles: COMPANY_MAIL_MANAGER_ROLES });
  return !!data;
}
async function requireManager(ctx: Ctx, companyId: string, action: string) {
  if (!(await isManager(ctx, companyId))) throw new Error("Only a company owner or admin can change company email.");
  await (await import("./sandbox.server")).denySandbox(ctx.userId, action, companyId);
}
async function companyName(ctx: Ctx, companyId: string) {
  const { data, error } = await ctx.supabase.from("companies").select("name").eq("id", companyId).single();
  if (error || !data) throw new Error("Company is not available.");
  return safeSenderName(data.name ?? "");
}

/** Status for the Email page and the send dialogs. Never returns a password. */
export const getCompanyMail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(companyInput)
  .handler(async ({ data, context }) => {
    const { data: member } = await context.supabase.rpc("is_member", { _company: data.companyId });
    if (!member) throw new Error("You are not a member of this company.");
    const canManage = await isManager(context, data.companyId);
    const { resolveCompanyMail } = await import("./company-mail.server");
    const { row, ready, reason } = await resolveCompanyMail(data.companyId);
    return {
      canManage, ready, reason,
      account: row ? publicCompanyMail(row, canManage) : null,
      storageReady: !!process.env["APP_USER_CONNECTION_KEY_SECRET"],
      mailboxTypes: { google_mail: !!clientKey("google_mail"), microsoft_outlook: !!clientKey("microsoft_outlook") },
    };
  });

export const saveCompanySmtp = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string; host: string; port: number; username: string; password?: string; fromEmail: string }) => ({
    companyId: String(input.companyId), settings: cleanSmtpSettings(input), password: input.password ? cleanSmtpPassword(input.password) : null,
  }))
  .handler(async ({ data, context }) => {
    await requireManager(context, data.companyId, "saveCompanySmtp");
    const { loadCompanyMail, saveCompanyMail, disconnectCompanyConnection } = await import("./company-mail.server");
    const existing = await loadCompanyMail(data.companyId);
    let ciphertext = existing?.provider === "smtp" && existing.smtp_host === data.settings.host && existing.smtp_username === data.settings.username ? existing.smtp_password_ciphertext : null;
    if (data.password) ciphertext = (await import("./connectionKeyCrypto.server")).encryptConnectionKey(data.password);
    if (!ciphertext) throw new Error("Enter the mail server password or app password.");
    // The company has one sender: switching to a mail server ends the earlier company mailbox connection.
    if (existing) await disconnectCompanyConnection(existing).catch(() => console.error("Earlier company mailbox connection could not be ended at the provider."));
    // Any change needs a fresh test before staff can send.
    await saveCompanyMail({
      company_id: data.companyId, provider: "smtp", from_email: data.settings.fromEmail,
      smtp_host: data.settings.host, smtp_port: data.settings.port, smtp_security: data.settings.security, smtp_username: data.settings.username,
      smtp_password_ciphertext: ciphertext, connection_key_ciphertext: null, verified_at: null, updated_by: context.userId,
    });
    return { ok: true as const };
  });

/** Starts a company-owned Gmail or Microsoft authorization, separate from every person's own connection. */
export const startCompanyMailConnect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(connectorInput)
  .handler(async ({ data, context }) => {
    await requireManager(context, data.companyId, "startCompanyMailConnect");
    const key = clientKey(data.connector);
    if (!key) throw new Error("This mailbox type has not been set up by the platform owner yet.");
    const request = getRequest();
    if (!request) throw new Error("Connect must start from the app.");
    const url = new URL(request.url);
    const sandboxHost = url.hostname === "localhost" ? request.headers.get("x-forwarded-host") : null;
    const returnUrl = new URL("/api/oauth/mail/return", sandboxHost ? `https://${sandboxHost}` : url.origin).toString();
    const { companyMailPrincipal, MAIL_GATEWAY } = await import("./company-mail.server");
    const { authorizeAppUserOAuth } = await import("@/integrations/lovable/appUserConnector");
    const credentialsConfiguration: Record<string, unknown> = { scopes: COMPANY_MAIL_SCOPES[data.connector] };
    if (data.connector === "microsoft_outlook") Object.assign(credentialsConfiguration, { domain_hint: "none", prompt: "select_account" });
    const { authorizationUrl } = await authorizeAppUserOAuth({ gatewayBaseUrl: MAIL_GATEWAY, connectorId: data.connector, appUserId: await companyMailPrincipal(data.companyId), clientAPIKey: key, returnUrl, credentialsConfiguration });
    return { authorizationUrl };
  });

/** Saves the company mailbox after the provider confirms its address. A test email is still required before staff can send. */
export const completeCompanyMailConnect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string; connector: string; code: string }) => ({ ...connectorInput(input), code: String(input.code ?? "").slice(0, 2000) }))
  .handler(async ({ data, context }) => {
    await requireManager(context, data.companyId, "completeCompanyMailConnect");
    const { exchangeAppUserOAuthCode, callAsAppUser, appUserReconnectRequired } = await import("@/integrations/lovable/appUserConnector");
    const { loadCompanyMail, saveCompanyMail, disconnectCompanyConnection, MAIL_GATEWAY } = await import("./company-mail.server");
    const { connectionAPIKey, connectorId } = await exchangeAppUserOAuthCode(MAIL_GATEWAY, data.code);
    if (connectorId !== data.connector) throw new Error("Connection returned the wrong mailbox type. Nothing was saved.");
    const path = data.connector === "google_mail" ? GOOGLE_IDENTITY_PATH : "/me?$select=mail,userPrincipalName";
    const res = await callAsAppUser({ gatewayBaseUrl: MAIL_GATEWAY, connectionAPIKey, connectorId, path, requiredScopes: COMPANY_MAIL_SCOPES[data.connector] });
    if (await appUserReconnectRequired(res) || !res.ok) {
      console.error(`Company mailbox profile verification failed for ${connectorId} [${res.status}]`);
      throw new Error("The mailbox did not grant sending access or its address could not be confirmed. Nothing was saved; connect again and allow sending.");
    }
    const profile = await res.json() as { mail?: string; userPrincipalName?: string };
    const email = (data.connector === "google_mail" ? verifiedGoogleEmail(profile) : profile.mail ?? profile.userPrincipalName ?? "").trim().toLowerCase();
    if (!isEmail(email)) throw new Error("The mailbox address could not be confirmed. Nothing was saved.");
    const existing = await loadCompanyMail(data.companyId);
    // One sender per company: a different earlier company mailbox is ended; the same one was replaced by this consent.
    if (existing && existing.provider !== data.connector) await disconnectCompanyConnection(existing).catch(() => console.error("Earlier company mailbox connection could not be ended at the provider."));
    const { encryptConnectionKey } = await import("./connectionKeyCrypto.server");
    await saveCompanyMail({
      company_id: data.companyId, provider: data.connector, from_email: email,
      smtp_host: null, smtp_port: null, smtp_security: null, smtp_username: null, smtp_password_ciphertext: null,
      connection_key_ciphertext: encryptConnectionKey(connectionAPIKey), verified_at: null, updated_by: context.userId,
    });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("access_audit").insert({ company_id: data.companyId, actor: context.userId, action: "company_email_connected", detail: JSON.stringify({ provider: data.connector, sender: email }) });
    return { ok: true as const, email };
  });

/** Sends one test message to the signed-in manager's own sign-in address only. */
export const testCompanyMail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(companyInput)
  .handler(async ({ data, context }) => {
    await requireManager(context, data.companyId, "testCompanyMail");
    const to = typeof context.claims["email"] === "string" ? context.claims["email"] : "";
    if (!isEmail(to)) throw new Error("Your sign-in has no email address to send the test to.");
    const { loadCompanyMail, deliverCompanyMail, recordCompanyMailCheck } = await import("./company-mail.server");
    const row = await loadCompanyMail(data.companyId);
    if (!row) throw new Error("Save the company email settings first.");
    const name = await companyName(context, data.companyId);
    const settled = await settleProviderAttempt(() => deliverCompanyMail(row, name, {
      to: [to], subject: `${name}: company email test`,
      text: `This is a test from Storm Buddy.\n\nIf you received it, documents sent from ${name} will come from ${row.from_email}.`,
    }), "company_mailbox");
    await recordCompanyMailCheck(data.companyId, settled.outcome === "accepted", settled.error);
    return { ok: settled.outcome === "accepted", to, error: settled.error };
  });

export const removeCompanyMail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(companyInput)
  .handler(async ({ data, context }) => {
    await requireManager(context, data.companyId, "removeCompanyMail");
    const { loadCompanyMail, disconnectCompanyConnection, removeCompanyMail: remove } = await import("./company-mail.server");
    const existing = await loadCompanyMail(data.companyId);
    if (existing) {
      try { await disconnectCompanyConnection(existing); }
      catch { throw new Error("The company mailbox could not be disconnected at the provider. Nothing was changed; please try again."); }
    }
    await remove(data.companyId);
    return { ok: true as const };
  });

type LeadMailInput = { companyId: string; leadId: string; to: string[]; subject: string; text: string; attachments?: MailAttachment[]; share?: boolean; idempotencyKey: string };

/** Sends a general customer email from the tested company sender for an authorized lead. */
export const sendCompanyLeadMail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: LeadMailInput) => ({
    companyId: String(input.companyId), leadId: String(input.leadId), share: !!input.share, idempotencyKey: String(input.idempotencyKey ?? ""),
    message: validateOutgoing({ to: input.to, subject: String(input.subject ?? ""), text: String(input.text ?? ""), attachments: input.attachments ?? [] }),
  }))
  .handler(async ({ data, context }) => {
    const { authorizeBusinessMail } = await import("./business-document.server");
    await authorizeBusinessMail(context, data.companyId, undefined, data.leadId);
    await (await import("./sandbox.server")).denySandbox(context.userId, "sendCompanyLeadMail", data.companyId);
    const { resolveCompanyMail, deliverCompanyMail } = await import("./company-mail.server");
    const { row, ready, reason } = await resolveCompanyMail(data.companyId);
    if (!row || !ready) throw new Error(`${reason ?? "Company email is not ready."} Nothing was sent.`);
    const name = await companyName(context, data.companyId);
    const sender = companyFromHeader(name, row.from_email);
    const { sendMailOnce } = await import("./gmail-outbox.server");
    const result = await sendMailOnce({
      userId: context.userId, companyId: data.companyId, key: data.idempotencyKey, sender: row.from_email, mode: "company_mailbox", service: "Company email",
      hashInput: { company: data.companyId, lead: data.leadId, sender: row.from_email, provider: row.provider, message: data.message },
    }, () => deliverCompanyMail(row, name, data.message));
    if (!result.ok) throw new Error(result.error ?? "This send is already being processed. Check the company mailbox's Sent folder; no duplicate was sent.");
    if (result.duplicate) return { ok: true as const, providerAccepted: true as const, saved: true, duplicate: true, sender: row.from_email };

    const sentAt = new Date().toISOString();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("access_audit").insert({
      company_id: data.companyId, lead_rec_id: data.leadId, actor: context.userId, action: "company_email_lead_delivery",
      detail: JSON.stringify({ provider: row.provider, sender: row.from_email, recipients: data.message.to, outcome: result.outcome, at: sentAt }),
    });
    const { error: saveError } = await context.supabase.from("mail_messages").insert({
      company_id: data.companyId, user_id: context.userId, connector_id: row.provider,
      provider_message_id: result.providerId ?? `company-${crypto.randomUUID()}`, provider_thread_id: null,
      direction: "out", from_addr: sender, to_addrs: [...data.message.to, ...(data.message.cc ?? [])].join(", "),
      subject: data.message.subject, snippet: data.message.text.slice(0, 200), sent_at: sentAt, lead_id: data.leadId, shared: data.share,
    });
    if (saveError) console.error(`Company provider accepted lead mail, but its CRM copy failed to save: ${saveError.message}`);
    return { ok: true as const, providerAccepted: true as const, saved: !saveError, duplicate: false, sender: row.from_email };
  });

type DocumentMailInput = { companyId: string; document: { kind: "estimate" | "invoice" | "document"; id: string }; to: string; subject: string; text: string; attachments?: MailAttachment[]; idempotencyKey: string };

/** Emails a saved estimate, invoice or contract from the company address. */
export const sendCompanyDocumentMail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: DocumentMailInput) => ({
    companyId: String(input.companyId), document: { kind: input.document?.kind, id: String(input.document?.id ?? "") },
    idempotencyKey: String(input.idempotencyKey ?? ""),
    message: validateOutgoing({ to: [String(input.to ?? "")], subject: String(input.subject ?? ""), text: String(input.text ?? ""), attachments: input.attachments ?? [] }),
  }))
  .handler(async ({ data, context }) => {
    const { authorizeBusinessMail } = await import("./business-document.server");
    await authorizeBusinessMail(context, data.companyId, data.document);
    await (await import("./sandbox.server")).denySandbox(context.userId, "sendCompanyDocumentMail", data.companyId);
    const { resolveCompanyMail, deliverCompanyMail } = await import("./company-mail.server");
    const { row, ready, reason } = await resolveCompanyMail(data.companyId);
    if (!row || !ready) throw new Error(`${reason ?? "Company email is not ready."} Nothing was sent.`);
    const name = await companyName(context, data.companyId);
    const { sendMailOnce } = await import("./gmail-outbox.server");
    const result = await sendMailOnce({
      userId: context.userId, companyId: data.companyId, key: data.idempotencyKey, sender: row.from_email, mode: "company_mailbox", service: "Company email",
      hashInput: { company: data.companyId, sender: row.from_email, provider: row.provider, document: data.document, message: data.message },
    }, () => deliverCompanyMail(row, name, data.message));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!result.duplicate) await supabaseAdmin.from("access_audit").insert({
      company_id: data.companyId, actor: context.userId, action: "company_email_delivery",
      detail: JSON.stringify({ document: data.document, provider: row.provider, sender: row.from_email, recipient: data.message.to[0], outcome: result.outcome }),
    });
    if (!result.ok) throw new Error(result.error ?? "This send is already being processed. Check the company mailbox's Sent folder; no duplicate was sent.");
    return { ok: true as const, duplicate: result.duplicate, sender: row.from_email };
  });
