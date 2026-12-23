import { createServerFn } from "@tanstack/react-start";
import { isCompanyMailProvider } from "./company-mail";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildGraphMessage, isMailConnector, isEmail, validateOutgoing, type MailAttachment, type MailConnector } from "./mail-format";
import { providerCall } from "./mail.functions";
import { duplicateDelivery, proposalContentHash, safeSenderName, settleProviderAttempt, verifiedReplyTo, type ProposalDeliveryMode, type ProposalDeliveryRecord } from "./proposal-delivery";

const companyInput = (input: { companyId: string }) => ({ companyId: String(input.companyId) });

async function requireProposalAccess(ctx: { supabase: any; userId: string }, companyId: string) {
  const { data: member } = await ctx.supabase.rpc("is_member", { _company: companyId });
  if (!member) throw new Error("You are not a member of this company.");
  const { data: allowed } = await ctx.supabase.rpc("has_perm", { _company: companyId, _area: "proposals", _action: "edit" });
  if (!allowed) throw new Error("You do not have permission to email proposals for this company.");
}

async function deliveryOptions(ctx: { supabase: any; userId: string }, companyId: string) {
  const [{ data: company }, { data: settings }, { listConnectionStatus }, { resolveCompanyMail }] = await Promise.all([
    ctx.supabase.from("companies").select("name").eq("id", companyId).single(),
    ctx.supabase.from("company_proposal_settings").select("reply_to,reply_to_verified_at").eq("company_id", companyId).maybeSingle(),
    import("./appUserConnections.server"),
    import("./company-mail.server"),
  ]);
  const companyMail = await resolveCompanyMail(companyId);
  const connections = await listConnectionStatus(ctx.userId);
  const companyName = safeSenderName(company?.name ?? "");
  const replyTo = verifiedReplyTo(settings?.reply_to, settings?.reply_to_verified_at);
  return {
    companyName,
    replyTo,
    company: { ready: companyMail.ready, reason: companyMail.reason, email: companyMail.row?.from_email ?? null, provider: companyMail.row?.provider ?? null, row: companyMail.row },
    providers: (["google_mail", "microsoft_outlook"] as const).map((connector) => {
      const connection = connections.find((row) => row.connector_id === connector);
      return { connector, connected: !!connection && !connection.reconnect_required && (connector !== "google_mail" || !!connection.gmail_send_only_at), email: connection?.mailbox_email ?? null, reconnectRequired: !!connection?.reconnect_required || (connector === "google_mail" && !!connection && !connection.gmail_send_only_at) };
    }),
    stormBuddy: {
      providerConfigured: !!process.env['LOVABLE_API_KEY'],
      senderAddress: "noreply@notify.stormbuddy.co",
      actualSender: `${companyName} <noreply@notify.stormbuddy.co>`,
      replyTo,
    },
  };
}

export const getProposalDeliveryOptions = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(companyInput)
  .handler(async ({ data, context }) => {
    await requireProposalAccess(context, data.companyId);
    const { company, ...options } = await deliveryOptions(context, data.companyId);
    // The saved row holds server-only fields; the browser gets status only.
    return { ...options, company: { ready: company.ready, reason: company.reason, email: company.email, provider: company.provider } };
  });

export const saveProposalReplyTo = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: { companyId: string; email: string }) => ({ companyId: String(input.companyId), email: String(input.email ?? "").trim() }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("set_company_proposal_reply_to", { _company: data.companyId, _email: data.email });
    if (error) throw new Error(error.message);
    return result;
  });

type SendProposalInput = {
  companyId: string;
  proposalId: number;
  leadId: string;
  mode: ProposalDeliveryMode;
  connector?: string;
  to: string;
  subject: string;
  text: string;
  attachments?: MailAttachment[];
  share?: boolean;
  idempotencyKey: string;
};

function asRecord(row: any): ProposalDeliveryRecord { return row as ProposalDeliveryRecord; }
function displayResult(row: ProposalDeliveryRecord, duplicate = false, saved = true) {
  return { ...duplicateDelivery(row), duplicate, saved, ok: row.outcome === "accepted" };
}

export const sendProposalEmail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: SendProposalInput) => input)
  .handler(async ({ data, context }) => {
    await requireProposalAccess(context, data.companyId);
    await (await import("./sandbox.server")).denySandbox(context.userId, "sendProposalEmail", data.companyId);
    if (!/^[A-Za-z0-9_-]{16,100}$/.test(data.idempotencyKey)) throw new Error("The delivery confirmation key is invalid. Reopen the proposal email review.");
    if (data.mode !== "connected_mailbox" && data.mode !== "stormbuddy" && data.mode !== "company_mailbox") throw new Error("Choose a valid delivery method.");
    if (data.mode === "connected_mailbox" && !isMailConnector(data.connector)) throw new Error("Choose the connected Gmail or Outlook mailbox.");
    const msg = validateOutgoing({ to: [data.to], subject: data.subject, text: data.text, attachments: data.attachments ?? [] });
    if (msg.to.length !== 1) throw new Error("Proposal delivery requires exactly one customer recipient.");
    const recipient = msg.to[0];
    if (!recipient) throw new Error("Add a recipient.");
    const [{ data: proposal, error: proposalError }, options] = await Promise.all([
      context.supabase.from("proposals").select("id,company_id,lead_rec_id,customer,summary").eq("id", data.proposalId).eq("company_id", data.companyId).eq("lead_rec_id", data.leadId).single(),
      deliveryOptions(context, data.companyId),
    ]);
    if (proposalError || !proposal) throw new Error("This proposal is not available in the selected company and lead.");
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const contentHash = await proposalContentHash({ recipient, subject: msg.subject, text: msg.text, attachments: msg.attachments ?? [] });

    const { data: prior } = await admin.from("proposal_email_deliveries").select("*").eq("user_id", context.userId).eq("idempotency_key", data.idempotencyKey).maybeSingle();
    if (prior) {
      if (prior.company_id !== data.companyId || prior.proposal_id !== data.proposalId || (prior.content_hash && prior.content_hash !== contentHash)) throw new Error("This confirmation key was already used for another delivery.");
      return displayResult(asRecord(prior), true);
    }
    const { data: sameContent } = await admin.from("proposal_email_deliveries").select("*")
      .eq("user_id", context.userId).eq("proposal_id", data.proposalId).eq("delivery_mode", data.mode).eq("content_hash", contentHash)
      .in("outcome", ["sending", "unconfirmed", "accepted"]).maybeSingle();
    if (sameContent) return displayResult(asRecord(sameContent), true);

    let connector: MailConnector | "stormbuddy" | "smtp";
    let actualSender: string;
    let replyTo: string | null;
    if (data.mode === "connected_mailbox") {
      connector = data.connector as MailConnector;
      const mailbox = options.providers.find((provider) => provider.connector === connector);
      if (!mailbox?.connected || !mailbox.email || !isEmail(mailbox.email)) {
        return { ok: false, duplicate: false, outcome: "rejected", canFallback: true, error: "The selected mailbox is disconnected or has no verified address. Reconnect it or explicitly choose Storm Buddy delivery.", actualSender: null, recipient: recipient, replyTo: null, sentAt: null, providerOutcome: "mailbox_disconnected" };
      }
      actualSender = `${options.companyName} <${mailbox.email}>`;
      replyTo = connector === "google_mail" ? mailbox.email : options.replyTo ?? mailbox.email;
    } else if (data.mode === "company_mailbox") {
      const company = options.company;
      if (!company.row || !company.ready || !company.email || !isCompanyMailProvider(company.provider)) {
        return { ok: false, duplicate: false, outcome: "rejected", canFallback: true, error: `${company.reason ?? "Company email is not ready."} Nothing was sent.`, actualSender: null, recipient: recipient, replyTo: null, sentAt: null, providerOutcome: "company_mail_not_ready" };
      }
      connector = company.provider;
      actualSender = `${options.companyName} <${company.email}>`;
      replyTo = company.email;
    } else {
      connector = "stormbuddy";
      if (!options.stormBuddy.providerConfigured) throw new Error("Storm Buddy delivery is not configured: the managed email service key is missing. Reconnect a mailbox or ask the platform owner to finish email setup.");
      if (!options.replyTo) throw new Error("Storm Buddy delivery needs a verified company Reply-To. A company owner must open Settings and save their confirmed sign-in address under Proposal email delivery.");
      if (msg.attachments?.length) throw new Error("Storm Buddy delivery cannot send attachments. Remove the attachments and include the proposal text/link, or use a connected mailbox for the PDF.");
      actualSender = options.stormBuddy.actualSender;
      replyTo = options.replyTo;
    }

    const { data: reserved, error: reserveError } = await admin.from("proposal_email_deliveries").insert({
      company_id: data.companyId, proposal_id: data.proposalId, lead_rec_id: data.leadId, user_id: context.userId,
      idempotency_key: data.idempotencyKey, delivery_mode: data.mode, connector_id: connector,
      actual_sender: actualSender, reply_to: replyTo, recipient: recipient, subject: msg.subject, content_hash: contentHash,
      outcome: "sending", provider_outcome: "provider_called",
    }).select("*").single();
    if (reserveError) {
      if (reserveError.code === "23505") {
        const { data: existing } = await admin.from("proposal_email_deliveries").select("*")
          .eq("user_id", context.userId).eq("proposal_id", data.proposalId).eq("delivery_mode", data.mode).eq("content_hash", contentHash)
          .in("outcome", ["sending", "unconfirmed", "accepted"]).maybeSingle();
        if (existing) return displayResult(asRecord(existing), true);
      }
      throw new Error(`Could not reserve the delivery audit: ${reserveError.message}`);
    }
    const delivery = asRecord(reserved);

    const settlement = await settleProviderAttempt(async () => {
      if (data.mode === "stormbuddy") {
        const { sendTemplateEmail } = await import("./email-templates/send-email");
        try {
          const result = await sendTemplateEmail("proposal-delivery", recipient, {
            templateData: { companyName: options.companyName, customerName: proposal.customer, proposalTitle: proposal.summary || msg.subject, subject: msg.subject, body: msg.text },
            replyTo: replyTo ?? undefined, fromName: options.companyName, idempotencyKey: `proposal-${delivery.id}`,
          });
          if (!result.sent) return { providerMessageId: null, providerOutcome: result.reason, suppressed: true };
          return { providerMessageId: null, providerOutcome: "stormbuddy_accepted" };
        } catch (error) {
          const e = error as { status?: number; providerStatus?: number };
          if (typeof e.status === "number" && typeof e.providerStatus !== "number") e.providerStatus = e.status;
          throw error;
        }
      }
      if (data.mode === "company_mailbox") {
        const { deliverCompanyMail } = await import("./company-mail.server");
        if (!options.company.row) throw Object.assign(new Error("Company email is not set up."), { providerStatus: 412 });
        return deliverCompanyMail(options.company.row, options.companyName, msg);
      }
      const mailConnector = connector as MailConnector;
      const fromEmail = actualSender.match(/<([^>]+)>$/)?.[1] ?? "";
      const providerMsg = { ...msg, replyTo: replyTo ?? undefined };
      if (mailConnector === "google_mail") {
        const { sendGmailOnce } = await import("./gmail-outbox.server");
        const result = await sendGmailOnce({ userId: context.userId, companyId: data.companyId, key: data.idempotencyKey, email: fromEmail, message: providerMsg }, (path, init) => providerCall(context.userId, "google_mail", path, init, "send the proposal"));
        if (!result.ok) throw Object.assign(new Error(result.error ?? "This send is already being processed; no duplicate sent."), result.outcome === "rejected" ? { providerStatus: 409 } : {});
        return { providerMessageId: result.providerId, providerOutcome: "gmail_accepted" };
      }
      await providerCall(context.userId, mailConnector, "/me/sendMail", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildGraphMessage({ ...providerMsg, from: actualSender })),
      }, "send the proposal");
      return { providerMessageId: null, providerOutcome: "outlook_accepted" };
    }, data.mode);

    const completedAt = new Date().toISOString();
    const { data: completed, error: completionError } = await admin.from("proposal_email_deliveries").update({
      outcome: settlement.outcome, provider_outcome: settlement.providerOutcome,
      provider_message_id: settlement.providerMessageId, error_message: settlement.error, completed_at: completedAt,
    }).eq("id", delivery.id).select("*").single();
    if (completionError) {
      console.error(`Proposal provider outcome ${settlement.providerOutcome} could not update delivery ${delivery.id}: ${completionError.message}`);
      throw new Error(`The provider outcome was ${settlement.outcome}, but the delivery record could not be completed. Do not retry until support checks delivery ${delivery.id}.`);
    }
    await admin.from("access_audit").insert({
      company_id: data.companyId, lead_rec_id: data.leadId, actor: context.userId, action: "proposal_email_delivery",
      detail: JSON.stringify({ deliveryId: delivery.id, proposalId: data.proposalId, mode: data.mode, sender: actualSender, recipient: recipient, outcome: settlement.outcome, providerOutcome: settlement.providerOutcome, at: completedAt }),
    });

    let saved = true;
    if (settlement.outcome === "accepted") {
      const { error: copyError } = await context.supabase.from("mail_messages").insert({
        company_id: data.companyId, user_id: context.userId, connector_id: connector,
        provider_message_id: settlement.providerMessageId ?? `stormbuddy-${delivery.id}`, provider_thread_id: null,
        direction: "out" as const, from_addr: actualSender, to_addrs: recipient, subject: msg.subject, snippet: msg.text.slice(0, 200),
        sent_at: completedAt, lead_id: data.leadId, shared: (data.mode === "company_mailbox" || connector !== "google_mail") && !!data.share,
      });
      if (copyError) { saved = false; console.error(`Proposal provider accepted delivery ${delivery.id}, but CRM copy failed: ${copyError.message}`); }
    }
    return displayResult(asRecord(completed), false, saved);
  });
