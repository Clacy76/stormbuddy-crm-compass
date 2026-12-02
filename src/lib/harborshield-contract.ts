import { z } from 'zod';
export const HARBORSHIELD_PROJECT_ID = 'e525c3b1-773f-4a1f-ae4e-6070c024443c';
const uuid = z.string().uuid();
export function harborIds(companyId: string, propertyId: string, linkId: string) {
  uuid.parse(companyId); uuid.parse(propertyId); uuid.parse(linkId);
  return { contractor: `crm:${companyId}`, homeowner: `crm:${companyId}:h:${linkId}`, property: `crm:${companyId}:p:${propertyId}`, job: `crm:${companyId}:j:${propertyId}` };
}
export const callbackSchema = z.object({
  schema_version: z.literal(1), event_id: uuid, company_id: uuid, binding_id: uuid, property_id: uuid,
  external_customer_id: z.string().min(1).max(128), version: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  type: z.enum(['enrollment.accepted', 'enrollment.revoked', 'consent.changed']),
  payload: z.object({ verified_email: z.string().email().max(320).optional(), remote_homeowner_id: uuid.optional(), remote_property_id: uuid.optional(), remote_enrollment_id: uuid.optional(), disclosure_version: z.string().min(1).max(100).optional(), monitoring: z.boolean().optional(), email: z.boolean().optional(), sms: z.boolean().optional(), call: z.boolean().optional() }).strict(),
}).strict();
export const RENQUEST_PATHS = { invite: '/api/public/renquest/v1/customers/invite', project: '/api/public/renquest/v1/projects', messages: '/api/public/renquest/v1/messages' } as const;
export function validPartnerTimestamp(timestamp: string, now: number) {
  if (!/^\d{13}$/.test(timestamp)) return false;
  const parsed = Number(timestamp);
  return Number.isSafeInteger(parsed) && Math.abs(now - parsed) <= 300_000;
}
export function validPortalOrigin(value: string | undefined) {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash ? url.origin : null; } catch { return null; }
}
export async function harborSignature(secret: string, timestamp: string, method: string, path: string, body: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`${timestamp}.${method}.${path}.${body}`)));
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
}
export function signaturesEqual(a: string, b: string) {
  if (!/^[a-f0-9]{64}$/.test(a) || !/^[a-f0-9]{64}$/.test(b)) return false;
  let difference = 0; for (let i = 0; i < 64; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
/** HarborShield 360 chat bridge: shapes returned by its signed partner endpoints, and pure selection rules. */
export const partnerMessageSchema = z.object({
  id: uuid, sender_type: z.string().max(40), sender_name: z.string().max(200).nullable().optional(), body: z.string().max(8000),
  origin: z.string().max(40).nullable().optional(), external_message_id: z.string().max(400).nullable().optional(), created_at: z.string().min(1).max(64),
}).passthrough();
export const partnerMessagesSchema = z.object({
  messages: z.array(partnerMessageSchema).max(200),
  next_cursor: z.object({ at: z.string().min(1).max(64), id: uuid }).nullable().optional(),
}).passthrough();
export type PartnerMessage = z.infer<typeof partnerMessageSchema>;
export type ChatCursor = { at: string; id: string };
/** Only messages the homeowner wrote inside HarborShield are copied into the CRM; our own echoes and any other sender are ignored. */
export function homeownerReplies(messages: PartnerMessage[]) {
  return messages.filter(m => m.sender_type === 'homeowner' && m.origin === 'harborshield' && m.body.trim().length > 0);
}
/** Position after the last message of a page, used when the portal does not hand back a cursor. */
export function pageCursor(messages: PartnerMessage[], next: ChatCursor | null | undefined, previous: ChatCursor | null): ChatCursor | null {
  if (next) return next;
  const last = messages[messages.length - 1];
  return last ? { at: last.created_at, id: last.id } : previous;
}
export const CHAT_MAX_ATTEMPTS = 5;
export type OutboundRow = { id: string; author_side: string; body: string; created_at: string; external_message_id: string | null };
export type DeliveryRow = { message_id: string; state: string; attempts: number };
/** Staff text messages written after the connection started that HarborShield has not confirmed yet. */
export function outboundCandidates(rows: OutboundRow[], deliveries: DeliveryRow[], startedAt: string, limit = 10) {
  const seen = new Map(deliveries.map(d => [d.message_id, d]));
  const start = Date.parse(startedAt);
  return rows.filter(r => {
    if (r.author_side !== 'contractor' || r.external_message_id !== null || !r.body.trim()) return false;
    if (!Number.isFinite(start) || Date.parse(r.created_at) < start) return false;
    const d = seen.get(r.id);
    return !d || (d.state !== 'delivered' && d.attempts < CHAT_MAX_ATTEMPTS);
  }).slice(0, limit);
}
