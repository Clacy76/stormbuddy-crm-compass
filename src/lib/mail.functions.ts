import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildGraphMessage, canChangeSharing, GOOGLE_MAIL_SCOPES, isMailConnector, mailProviderError, validateOutgoing, type MailConnector, type OutgoingMail } from "@/lib/mail-format";
import { assertGmailNewMessage, assertGmailOperation, GOOGLE_IDENTITY_PATH, verifiedGoogleEmail } from "./gmail-send-only";

const GATEWAY = "https://connector-gateway.lovable.dev";
const SCOPES: Record<MailConnector, string[]> = {
  google_mail: [...GOOGLE_MAIL_SCOPES],
  microsoft_outlook: ["openid", "profile", "email", "offline_access", "User.Read", "Mail.Read", "Mail.Send"],
};
const clientKey = (c: MailConnector) => process.env[c === "google_mail" ? "GOOGLE_MAIL_APP_USER_CONNECTOR_CLIENT_API_KEY" : "MICROSOFT_OUTLOOK_APP_USER_CONNECTOR_CLIENT_API_KEY"];
const connectorInput = (i: { connector: string }) => { if (!isMailConnector(i.connector)) throw new Error("Unknown mailbox type"); return { connector: i.connector as MailConnector }; };

export class MailProviderRequestError extends Error {
  constructor(message: string, public readonly providerStatus: number | null, public readonly code?: string) { super(message); this.name = "MailProviderRequestError"; }
}

export async function providerCall(userId: string, connector: MailConnector, path: string, init?: RequestInit, action = "complete the mailbox request") {
  if (connector === "google_mail") assertGmailOperation(path, init?.method ?? "GET");
  const { getConnectionKeyForUser, markReconnect } = await import("@/lib/appUserConnections.server");
  const { callAsAppUser, appUserReconnectRequired } = await import("@/integrations/lovable/appUserConnector");
  const key = await getConnectionKeyForUser(userId, connector);
  if (!key) throw new MailProviderRequestError("This mailbox is not connected. Open Email settings and connect it, or explicitly choose Storm Buddy delivery.", 412, "mailbox_disconnected");
  const res = await callAsAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey: key, connectorId: connector, path, init, requiredScopes: SCOPES[connector] });
  // The gateway refreshes expiring access tokens with the stored offline grant.
  // Only credential_* failures require a new user consent; other 401s remain errors.
  if (await appUserReconnectRequired(res)) { await markReconnect(userId, connector); throw new MailProviderRequestError("RECONNECT: Your mailbox access needs to be renewed. Click Reconnect, or explicitly choose Storm Buddy delivery.", 401, "reconnect"); }
  if (!res.ok) {
    const body = await res.text();
    console.error(`Mail provider ${connector} ${path} [${res.status}]: ${body.slice(0, 1000)}`);
    throw new MailProviderRequestError(mailProviderError(connector, res.status, body, action), res.status);
  }
  return res;
}

export const getMailStatus = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { listConnectionStatus } = await import("@/lib/appUserConnections.server");
  const rows = await listConnectionStatus(context.userId);
  const { data: sigs } = await context.supabase.from("mail_settings").select("connector_id, signature").eq("user_id", context.userId);
  return {
    encryptionReady: !!process.env['APP_USER_CONNECTION_KEY_SECRET'],
    providers: (["google_mail", "microsoft_outlook"] as const).map((c) => {
      const r = rows.find((x) => x.connector_id === c);
      return { connector: c, configured: !!clientKey(c), connected: !!r, email: r?.mailbox_email ?? null, reconnectRequired: !!r?.reconnect_required, sendOnlyReconnect: c === "google_mail" && !!r && !r.gmail_send_only_at, signature: sigs?.find((s) => s.connector_id === c)?.signature ?? "" };
    }),
  };
});

/** Verifies the saved grant with a profile-only request; never lists or reads mailbox messages. */
export const checkMailConnection = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(connectorInput).handler(async ({ data, context }) => {
  const path = data.connector === "google_mail" ? GOOGLE_IDENTITY_PATH : "/me?$select=mail,userPrincipalName";
  const res = await providerCall(context.userId, data.connector, path, undefined, "verify the connection");
  const profile = await res.json() as { emailAddress?: string; mail?: string; userPrincipalName?: string };
  return { ok: true as const, email: data.connector === "google_mail" ? verifiedGoogleEmail(profile) : profile.mail ?? profile.userPrincipalName ?? null };
});

export const startMailConnect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(connectorInput).handler(async ({ data, context }) => {
  const key = clientKey(data.connector);
  if (!key) throw new Error("This mailbox type has not been set up by the account owner yet.");
  const request = getRequest();
  if (!request) throw new Error("Connect must start from the app.");
  const url = new URL(request.url);
  const sandboxHost = url.hostname === "localhost" ? request.headers.get("x-forwarded-host") : null;
  const returnUrl = new URL("/api/oauth/mail/return", sandboxHost ? `https://${sandboxHost}` : url.origin).toString();
  const { authorizeAppUserOAuth } = await import("@/integrations/lovable/appUserConnector");
  const credentialsConfiguration: Record<string, unknown> = { scopes: SCOPES[data.connector] };
  if (data.connector === "microsoft_outlook") Object.assign(credentialsConfiguration, { domain_hint: "none", prompt: "select_account" });
  const { authorizationUrl } = await authorizeAppUserOAuth({ gatewayBaseUrl: GATEWAY, connectorId: data.connector, appUserId: context.userId, clientAPIKey: key, returnUrl, credentialsConfiguration });
  return { authorizationUrl };
});

export const completeMailConnect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { connector: string; code: string }) => ({ ...connectorInput(i), code: String(i.code ?? "").slice(0, 2000) }))
  .handler(async ({ data, context }) => {
    const { exchangeAppUserOAuthCode, callAsAppUser, appUserReconnectRequired } = await import("@/integrations/lovable/appUserConnector");
    const { saveConnectionKeyForUser } = await import("@/lib/appUserConnections.server");
    const { connectionAPIKey, connectorId } = await exchangeAppUserOAuthCode(GATEWAY, data.code);
    if (connectorId !== data.connector) throw new Error("Connection returned the wrong mailbox type.");
    let email: string | null = null;
    const path = data.connector === "google_mail" ? GOOGLE_IDENTITY_PATH : "/me?$select=mail,userPrincipalName";
    const res = await callAsAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey, connectorId, path, requiredScopes: SCOPES[data.connector] });
    if (await appUserReconnectRequired(res)) throw new Error("MAIL_PROFILE: The mailbox grant needs to be renewed.");
    if (!res.ok) {
      console.error(`Mailbox profile verification failed for ${connectorId} [${res.status}]`);
      throw new Error(`MAIL_PROFILE: Mailbox profile verification failed [${res.status}].`);
    }
    const j = await res.json();
    email = data.connector === "google_mail" ? verifiedGoogleEmail(j) : j.mail ?? j.userPrincipalName ?? null;
    await saveConnectionKeyForUser(context.userId, connectorId, connectionAPIKey, email);
    return { ok: true, email };
  });

export const disconnectMail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(connectorInput).handler(async ({ data, context }) => {
  const { getConnectionKeyForUser, deleteConnection } = await import("@/lib/appUserConnections.server");
  const { disconnectAppUser } = await import("@/integrations/lovable/appUserConnector");
  const key = await getConnectionKeyForUser(context.userId, data.connector);
  if (key) {
    try { await disconnectAppUser({ gatewayBaseUrl: GATEWAY, connectionAPIKey: key, connectorId: data.connector }); }
    catch { throw new Error("The provider connection could not be disconnected. Your saved connection was left unchanged; please try again."); }
  }
  await deleteConnection(context.userId, data.connector);
  return { ok: true };
});

/** Deletes only StormBuddy's saved copies, never messages in the provider mailbox. */
export const deleteSavedMailboxData = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { connector: string; companyId: string }) => ({ ...connectorInput(i), companyId: String(i.companyId) }))
  .handler(async ({ data, context }) => {
    const { data: deleted, error } = await context.supabase.from("mail_messages").delete()
      .eq("company_id", data.companyId).eq("user_id", context.userId).eq("connector_id", data.connector).select("id");
    if (error) throw new Error(error.message);
    return { ok: true, deleted: deleted?.length ?? 0 };
  });

export const saveMailSignature = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { connector: string; signature: string }) => ({ ...connectorInput(i), signature: String(i.signature ?? "").slice(0, 4000) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("mail_settings").upsert({ user_id: context.userId, connector_id: data.connector, signature: data.signature, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

type SendInput = OutgoingMail & { connector: string; companyId: string; leadId?: string | null; share?: boolean; replyToProviderId?: string | null; threadId?: string | null; idempotencyKey?: string; document?: { kind: "estimate" | "invoice" | "document"; id: string } };

export const sendMail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: SendInput) => ({ ...i, ...connectorInput(i) }))
  .handler(async ({ data, context }) => {
    const { data: member } = await context.supabase.rpc("is_member", { _company: data.companyId });
    if (!member) throw new Error("You are not a member of this company.");
    if (data.connector === "google_mail") {
      assertGmailNewMessage(data);
      const { authorizeBusinessMail } = await import("./business-document.server");
      await authorizeBusinessMail(context, data.companyId, data.document, data.leadId);
      await (await import("./sandbox.server")).denySandbox(context.userId, "sendMail", data.companyId);
    } else if (data.document) {
      const { authorizeBusinessMail } = await import("./business-document.server");
      await authorizeBusinessMail(context, data.companyId, data.document, data.leadId);
      await (await import("./sandbox.server")).denySandbox(context.userId, "sendMail", data.companyId);
    }
    const { data: sig } = await context.supabase.from("mail_settings").select("signature").eq("user_id", context.userId).eq("connector_id", data.connector).maybeSingle();
    const msg = validateOutgoing({ ...data, signature: sig?.signature ?? "" });
    let providerId = `local-${crypto.randomUUID()}`;
    let threadId = data.threadId ?? null;
    if (data.connector === "google_mail") {
      const { listConnectionStatus } = await import("./appUserConnections.server");
      const account = (await listConnectionStatus(context.userId)).find((r) => r.connector_id === "google_mail");
      if (!account?.mailbox_email || account.reconnect_required || !account.gmail_send_only_at) throw new Error("Reconnect Gmail for send-only access before sending. Existing saved data is unchanged.");
      const { sendGmailOnce } = await import("./gmail-outbox.server");
      const result = await sendGmailOnce({ userId: context.userId, companyId: data.companyId, key: data.idempotencyKey ?? "", email: account.mailbox_email, message: msg, record: data.document ?? data.leadId ?? null }, (path, init) => providerCall(context.userId, "google_mail", path, init, "send the email"));
      if (!result.ok) throw new Error(result.error ?? "This send is already being processed. Check Gmail Sent; no duplicate was sent.");
      if (result.duplicate) return { ok: true as const, providerAccepted: true as const, saved: true, duplicate: true, attachments: msg.attachments?.length ?? 0 };
      providerId = result.providerId ?? providerId;
      threadId = null;
    } else if (data.replyToProviderId) {
      const g = buildGraphMessage(msg);
      await providerCall(context.userId, "microsoft_outlook", `/me/messages/${encodeURIComponent(data.replyToProviderId)}/reply`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: { toRecipients: g.message.toRecipients, ccRecipients: g.message.ccRecipients, attachments: g.message.attachments }, comment: g.message.body.content }),
      }, "send the reply");
    } else {
      await providerCall(context.userId, "microsoft_outlook", "/me/sendMail", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(buildGraphMessage(msg)) }, "send the email");
    }
    const share = data.connector !== "google_mail" && !!data.share && !!data.leadId;
    const { error: saveError } = await context.supabase.from("mail_messages").insert({
      company_id: data.companyId, user_id: context.userId, connector_id: data.connector, provider_message_id: providerId, provider_thread_id: threadId,
      direction: "out", to_addrs: [...msg.to, ...(msg.cc ?? [])].join(", "), subject: msg.subject, snippet: msg.text.slice(0, 200),
      sent_at: new Date().toISOString(), lead_id: data.leadId ?? null, shared: share,
    });
    if (saveError) console.error(`Provider accepted mail ${providerId}, but its CRM copy failed to save: ${saveError.message}`);
    // Never turn an accepted send into a generic failure that encourages a duplicate retry.
    return { ok: true as const, providerAccepted: true as const, saved: !saveError, attachments: msg.attachments?.length ?? 0 };
  });

/** Pulls the user's most recent messages (headers only) into their private list. */
export const syncMail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { connector: string; companyId: string }) => ({ ...connectorInput(i), companyId: String(i.companyId) }))
  .handler(async ({ data, context }) => {
    if (data.connector === "google_mail") throw new Error("Gmail is send-only. Replies arrive in Gmail; Outlook syncing is unchanged.");
    const { data: member } = await context.supabase.rpc("is_member", { _company: data.companyId });
    if (!member) throw new Error("You are not a member of this company.");
    type Row = { provider_message_id: string; provider_thread_id: string | null; direction: "in" | "out"; from_addr: string | null; to_addrs: string | null; subject: string | null; snippet: string | null; sent_at: string | null };
    const rows: Row[] = [];
    {
      const sel = "$select=id,conversationId,subject,bodyPreview,from,toRecipients,receivedDateTime,sentDateTime&$top=15&$orderby=receivedDateTime desc";
      for (const [folder, dir] of [["inbox", "in"], ["sentitems", "out"]] as const) {
        const j = await (await providerCall(context.userId, "microsoft_outlook", `/me/mailFolders/${folder}/messages?${sel}`)).json();
        for (const m of j.value ?? []) rows.push({ provider_message_id: m.id, provider_thread_id: m.conversationId ?? null, direction: dir, from_addr: m.from?.emailAddress ? `${m.from.emailAddress.name ?? ""} <${m.from.emailAddress.address}>` : null, to_addrs: (m.toRecipients ?? []).map((r: { emailAddress: { address: string } }) => r.emailAddress.address).join(", "), subject: m.subject ?? null, snippet: m.bodyPreview ?? null, sent_at: m.receivedDateTime ?? m.sentDateTime ?? null });
      }
    }
    if (rows.length) {
      const { error } = await context.supabase.from("mail_messages").upsert(
        rows.map((r) => ({ ...r, company_id: data.companyId, user_id: context.userId, connector_id: data.connector })),
        { onConflict: "company_id,user_id,connector_id,provider_message_id", ignoreDuplicates: true },
      );
      if (error) throw new Error(error.message);
    }
    return { synced: rows.length };
  });

export const setMailSharing = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { id: string; share: boolean; leadId: string | null }) => ({ id: String(i.id), share: !!i.share, leadId: i.leadId ? String(i.leadId) : null }))
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase.from("mail_messages").select("id, company_id, user_id, provider_thread_id, connector_id").eq("id", data.id).maybeSingle();
    if (!row || !canChangeSharing(row, context.userId, data.share, data.leadId)) throw new Error("Only the mailbox owner can change sharing.");
    if (row.connector_id === "google_mail") throw new Error("Gmail thread sharing is no longer available. Existing saved records have not been deleted.");
    // Share or unshare this conversation only inside the selected company.
    let q = context.supabase.from("mail_messages").update({ shared: data.share, lead_id: data.share ? data.leadId : null }).eq("company_id", row.company_id).eq("user_id", context.userId);
    q = row.provider_thread_id ? q.eq("connector_id", row.connector_id).eq("provider_thread_id", row.provider_thread_id) : q.eq("id", row.id);
    const { error } = await q;
    if (error) throw new Error(error.message);
    return { ok: true };
  });
