import { buildGmailRaw, gmailSendReceipt, type OutgoingMail } from "./mail-format";
import { GMAIL_SEND_PATH, gmailSenderMessage } from "./gmail-send-only";
import { proposalContentHash, settleProviderAttempt, type ProposalDeliveryMode, type ProviderReceipt } from "./proposal-delivery";

type Store = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];

/**
 * One durable reservation per confirmation key and per identical content, taken
 * before the single provider call. Auth and record checks must precede it.
 */
export async function sendMailOnce(input: { userId: string; companyId: string; key: string; sender: string; hashInput: unknown; mode?: ProposalDeliveryMode; service?: string }, attempt: () => Promise<ProviderReceipt>, testStore?: Store) {
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(input.key)) throw new Error("Reopen the email review before sending.");
  const db = testStore ?? (await import("@/integrations/supabase/client.server")).supabaseAdmin;
  const service = input.service ?? "Gmail";
  const hash = await proposalContentHash(input.hashInput);
  const { data: prior, error: priorError } = await db.from("gmail_send_attempts").select("*").eq("user_id", input.userId).eq("idempotency_key", input.key).maybeSingle();
  if (priorError) throw new Error("Could not check the previous send. Nothing was sent.");
  const result = (row: { outcome: string; error_message: string | null; provider_message_id: string | null }, duplicate: boolean) => ({ ok: row.outcome === "accepted", providerAccepted: row.outcome === "accepted", outcome: row.outcome, error: row.error_message, duplicate, providerId: row.provider_message_id });
  if (prior) {
    if (prior.company_id !== input.companyId || prior.content_hash !== hash) throw new Error("This send confirmation belongs to different content or another company.");
    return result(prior, true);
  }
  const { data: reserved, error } = await db.from("gmail_send_attempts").insert({ company_id: input.companyId, user_id: input.userId, idempotency_key: input.key, content_hash: hash, actual_sender: input.sender }).select("*").single();
  if (error || !reserved) {
    if (error?.code === "23505") {
      const { data: existing } = await db.from("gmail_send_attempts").select("*").eq("user_id", input.userId).eq("company_id", input.companyId).eq("content_hash", hash).in("outcome", ["sending", "accepted", "unconfirmed"]).maybeSingle();
      if (existing) return result(existing, true);
    }
    throw new Error("Could not reserve this send safely. Nothing was sent.");
  }
  const settled = await settleProviderAttempt(attempt, input.mode ?? "connected_mailbox");
  // A failed settlement write leaves 'sending', which also blocks retries.
  const { error: saveError } = await db.from("gmail_send_attempts").update({ outcome: settled.outcome === "suppressed" ? "rejected" : settled.outcome, provider_message_id: settled.providerMessageId, error_message: settled.error, completed_at: new Date().toISOString() }).eq("id", reserved.id);
  if (saveError) console.error(`${service} send outcome could not be recorded; reservation retained.`);
  return { ok: settled.outcome === "accepted", providerAccepted: settled.outcome === "accepted", outcome: settled.outcome, error: settled.error, duplicate: false, providerId: settled.providerMessageId };
}

/** Auth and record checks must precede this private reservation boundary. */
export async function sendGmailOnce(input: { userId: string; companyId: string; key: string; email: string; message: OutgoingMail; record?: unknown }, call: (path: string, init: RequestInit) => Promise<Response>, testStore?: Store) {
  const message = gmailSenderMessage(input.message, input.email);
  return sendMailOnce({ userId: input.userId, companyId: input.companyId, key: input.key, sender: input.email, hashInput: { company: input.companyId, email: input.email, message } }, async () => {
    const response = await call(GMAIL_SEND_PATH, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ raw: buildGmailRaw(message) }) });
    if (!response.ok) throw Object.assign(new Error(`Gmail rejected the request (${response.status}); no success was recorded.`), { providerStatus: response.status });
    const receipt = gmailSendReceipt(await response.json());
    return { providerMessageId: receipt.id, providerOutcome: "gmail_accepted" };
  }, testStore);
}
