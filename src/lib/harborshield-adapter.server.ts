import { z } from 'zod';
import { harborSignature, partnerMessagesSchema, RENQUEST_PATHS, validHarborInviteUrl, validPortalOrigin, type ChatCursor, type PartnerMessage } from '@/lib/harborshield-contract';
export type HarborConfig = { origin?: string; secret?: string; tenantId?: string; deployedAuthVerified: boolean; syncEnabled: boolean };
type Ready = { origin: string; secret: string; tenantId: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HELD = { state: 'held' as const, reason: 'Deployed portal auth/configuration not verified' };
/** Fail closed: every piece must be present, and the tenant must be a company UUID. */
function ready(config: HarborConfig): Ready | null {
  const origin = validPortalOrigin(config.origin); const tenantId = config.tenantId?.toLowerCase();
  if (!origin || !config.secret || config.secret.length < 32 || !tenantId || !UUID.test(tenantId) || !config.deployedAuthVerified || !config.syncEnabled) return null;
  return { origin, secret: config.secret, tenantId };
}
/** One signed, tenant-bound call. Never retried here; null means no usable answer arrived. */
async function signedCall(target: Ready, method: 'GET' | 'POST', pathWithQuery: string, body: string, fetcher: typeof fetch) {
  const timestamp = Date.now().toString();
  const headers: Record<string, string> = { 'x-renquest-partner': 'stormbuddy', 'x-renquest-tenant': target.tenantId, 'x-renquest-timestamp': timestamp, 'x-renquest-signature': await harborSignature(target.secret, timestamp, method, pathWithQuery, body) };
  try {
    const response = method === 'POST'
      ? await fetcher(`${target.origin}${pathWithQuery}`, { method, redirect: 'error', signal: AbortSignal.timeout(15000), headers: { ...headers, 'Content-Type': 'application/json' }, body })
      : await fetcher(`${target.origin}${pathWithQuery}`, { method, redirect: 'error', signal: AbortSignal.timeout(15000), headers });
    let json: unknown = null;
    if (response.ok) { try { json = await response.json(); } catch { json = null; } }
    return { status: response.status, ok: response.ok, json };
  } catch { return null; }
}
/** Explicitly invoked only after verified setup. No scheduler is connected. */
export async function sendRenquest(config: HarborConfig, operation: 'invite' | 'project', payload: Record<string, unknown>, fetcher: typeof fetch = fetch) {
  const target = ready(config);
  if (!target) return HELD;
  const result = await signedCall(target, 'POST', RENQUEST_PATHS[operation], JSON.stringify(payload), fetcher);
  if (!result) return { state: 'ambiguous' as const };
  if (!result.ok) return { state: result.status >= 500 ? 'ambiguous' as const : 'failed' as const, status: result.status };
  const value = result.json;
  if (!value || typeof value !== 'object') return { state: 'ambiguous' as const };
  const receipt = operation === 'invite' ? ('link_id' in value ? value.link_id : null) : ('project_id' in value ? value.project_id : null);
  if (typeof receipt !== 'string' || !receipt) return { state: 'ambiguous' as const };
  return { state: 'delivered' as const, receiptId: receipt };
}

/** Chat is on for exactly one company: the one named in server settings alongside the portal address and signing secret. */
export function harborChatConfig(companyId: string, env: Record<string, string | undefined> = process.env): HarborConfig {
  const tenant = env['HARBORSHIELD_CHAT_COMPANY_ID']?.trim().toLowerCase(); const origin = env['HARBORSHIELD_PORTAL_ORIGIN']?.trim(); const secret = env['HARBORSHIELD_PARTNER_SECRET'];
  const on = Boolean(tenant) && tenant === companyId.toLowerCase();
  return { ...(origin ? { origin } : {}), ...(secret ? { secret } : {}), ...(on && tenant ? { tenantId: tenant } : {}), deployedAuthVerified: on, syncEnabled: on };
}
export function harborChatConfigured(companyId: string, env: Record<string, string | undefined> = process.env) { return ready(harborChatConfig(companyId, env)) !== null; }

const inviteResult = z.object({ link_id: z.string().min(1), status: z.string().min(1), invite_url: z.string().url().nullable().optional() }).passthrough();
export async function inviteHomeowner(config: HarborConfig, payload: { external_customer_id: string; email: string; name: string; external_tenant_id: string; external_property_id: string; external_lead_id?: string }, fetcher: typeof fetch = fetch) {
  const target = ready(config);
  if (!target) return HELD;
  const result = await signedCall(target, 'POST', RENQUEST_PATHS.invite, JSON.stringify(payload), fetcher);
  if (!result) return { state: 'ambiguous' as const };
  if (result.status === 403) return { state: 'refused' as const };
  if (!result.ok) return { state: result.status >= 500 ? 'ambiguous' as const : 'failed' as const, status: result.status };
  const parsed = inviteResult.safeParse(result.json);
  if (!parsed.success) return { state: 'ambiguous' as const };
  // A link is trusted only when it is HarborShield's own invitation page on the configured address; anything else is never shown or emailed.
  const raw = parsed.data.invite_url ?? null;
  const inviteUrl = raw ? validHarborInviteUrl(raw, target.origin) : null;
  if (raw && !inviteUrl) return { state: 'untrusted' as const };
  if (!inviteUrl && parsed.data.status !== 'linked') return { state: 'ambiguous' as const };
  return { state: 'delivered' as const, linkId: parsed.data.link_id, status: parsed.data.status, inviteUrl };
}
const postResult = z.object({ message_id: z.string().min(1), duplicate: z.boolean().optional() }).passthrough();
/** The CRM message's own ID is the idempotency key, so sending it again can never create a second copy. */
export async function postChatMessage(config: HarborConfig, message: { external_customer_id: string; external_message_id: string; sender_name: string; body: string }, fetcher: typeof fetch = fetch) {
  const target = ready(config);
  if (!target) return HELD;
  const result = await signedCall(target, 'POST', RENQUEST_PATHS.messages, JSON.stringify({ ...message, sender_type: 'contractor' }), fetcher);
  if (!result) return { state: 'ambiguous' as const };
  if (result.status === 403 || result.status === 404) return { state: 'gone' as const };
  if (!result.ok) return { state: result.status >= 500 ? 'ambiguous' as const : 'failed' as const, status: result.status };
  const parsed = postResult.safeParse(result.json);
  if (!parsed.success) return { state: 'ambiguous' as const };
  return { state: 'delivered' as const, messageId: parsed.data.message_id, duplicate: parsed.data.duplicate === true };
}
export async function readChatMessages(config: HarborConfig, externalCustomerId: string, cursor: ChatCursor | null, fetcher: typeof fetch = fetch): Promise<{ state: 'held' } | { state: 'unavailable' } | { state: 'failed' } | { state: 'ok'; messages: PartnerMessage[]; nextCursor: ChatCursor | null }> {
  const target = ready(config);
  if (!target) return { state: 'held' };
  const query = new URLSearchParams({ external_customer_id: externalCustomerId });
  if (cursor) { query.set('cursor_at', cursor.at); query.set('cursor_id', cursor.id); }
  const result = await signedCall(target, 'GET', `${RENQUEST_PATHS.messages}?${query.toString()}`, '', fetcher);
  if (!result) return { state: 'failed' };
  if (result.status === 403 || result.status === 404) return { state: 'unavailable' };
  if (!result.ok) return { state: 'failed' };
  const parsed = partnerMessagesSchema.safeParse(result.json);
  if (!parsed.success) return { state: 'failed' };
  return { state: 'ok', messages: parsed.data.messages, nextCursor: parsed.data.next_cursor ?? null };
}
