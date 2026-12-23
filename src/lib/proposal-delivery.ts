import { isEmail } from "./mail-format";

export type ProposalDeliveryMode = "connected_mailbox" | "stormbuddy" | "company_mailbox";
export type ProposalDeliveryOutcome = "sending" | "accepted" | "rejected" | "suppressed" | "unconfirmed";

export type ProposalDeliveryRecord = {
  id: string;
  outcome: ProposalDeliveryOutcome;
  delivery_mode: ProposalDeliveryMode;
  actual_sender: string;
  recipient: string;
  reply_to: string | null;
  provider_outcome: string;
  provider_message_id: string | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
};

export function safeSenderName(companyName: string) {
  const cleaned = companyName.replace(/[\r\n"\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 150);
  if (!cleaned) throw new Error("Add a company name before sending a proposal.");
  return cleaned;
}

export function verifiedReplyTo(value: string | null | undefined, verifiedAt: string | null | undefined) {
  const email = value?.trim().toLowerCase() ?? "";
  if (!verifiedAt || !isEmail(email) || /[\r\n]/.test(value ?? "")) return null;
  return email;
}

export function classifyProviderFailure(error: unknown): { outcome: "rejected" | "unconfirmed"; canFallback: boolean; message: string } {
  const e = error as { message?: unknown; providerStatus?: unknown; code?: unknown };
  const message = typeof e?.message === "string" ? e.message : "The provider did not confirm delivery.";
  const status = typeof e?.providerStatus === "number" ? e.providerStatus : null;
  const disconnected = e?.code === "mailbox_disconnected" || e?.code === "reconnect";
  // A definite HTTP rejection/disconnect can offer a new, explicitly selected fallback.
  // Network exceptions, missing receipts and 5xx responses remain ambiguous: never auto-retry.
  const definitive = disconnected || (status !== null && status !== 408 && status >= 400 && status < 500);
  return {
    outcome: definitive ? "rejected" : "unconfirmed",
    canFallback: definitive,
    message: definitive ? message : `${message} Delivery is unconfirmed; check the provider's Sent folder before any retry or fallback.`,
  };
}

export function duplicateDelivery(record: ProposalDeliveryRecord | null | undefined) {
  if (!record) return null;
  return {
    ok: record.outcome === "accepted",
    duplicate: true as const,
    outcome: record.outcome,
    canFallback: record.delivery_mode !== "stormbuddy" && record.outcome === "rejected",
    deliveryId: record.id,
    actualSender: record.actual_sender,
    recipient: record.recipient,
    replyTo: record.reply_to,
    providerOutcome: record.provider_outcome,
    providerMessageId: record.provider_message_id,
    sentAt: record.completed_at,
    error: record.error_message,
  };
}

export async function proposalContentHash(content: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(content));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export type ProviderReceipt = { providerMessageId: string | null; providerOutcome: string };
export type ProviderSettlement = {
  outcome: "accepted" | "rejected" | "suppressed" | "unconfirmed";
  providerOutcome: string;
  providerMessageId: string | null;
  error: string | null;
  canFallback: boolean;
};

/** Mockable provider boundary: every attempted send settles exactly one audit outcome. */
export async function settleProviderAttempt(
  send: () => Promise<ProviderReceipt & { suppressed?: boolean }>,
  mode: ProposalDeliveryMode,
): Promise<ProviderSettlement> {
  try {
    const receipt = await send();
    if (receipt.suppressed) return { outcome: "suppressed", providerOutcome: receipt.providerOutcome, providerMessageId: null, error: "The recipient has unsubscribed or is suppressed. No email was sent.", canFallback: false };
    return { outcome: "accepted", providerOutcome: receipt.providerOutcome, providerMessageId: receipt.providerMessageId, error: null, canFallback: false };
  } catch (error) {
    const failure = classifyProviderFailure(error);
    return { outcome: failure.outcome, providerOutcome: failure.outcome === "rejected" ? "provider_rejected" : "provider_unconfirmed", providerMessageId: null, error: failure.message, canFallback: mode !== "stormbuddy" && failure.canFallback };
  }
}
