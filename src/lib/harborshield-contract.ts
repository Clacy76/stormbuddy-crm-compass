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

/** HarborShield 360 homeowner invitation: link trust, enablement blockers and the status staff see on a lead. */
export const HARBOR_INVITE_PATH = /^\/invite\/[a-f0-9]{48}$/;
/** Only HarborShield's own invitation page on the configured portal address is ever shown, copied or emailed. */
export function validHarborInviteUrl(value: string | null | undefined, portalOrigin: string | undefined) {
  const origin = validPortalOrigin(portalOrigin);
  if (!origin || !value) return null;
  try {
    const url = new URL(value);
    return url.origin === origin && !url.username && !url.password && !url.search && !url.hash && HARBOR_INVITE_PATH.test(url.pathname) ? url.href : null;
  } catch { return null; }
}
export type HarborInviteBlocker = 'portal_address' | 'signing_secret' | 'company_not_chosen' | 'other_company';
/** Names what is missing, never a value. Empty means invitations can be issued for this company. */
export function harborInviteBlockers(companyId: string, env: Record<string, string | undefined>): HarborInviteBlocker[] {
  const blockers: HarborInviteBlocker[] = [];
  if (!validPortalOrigin(env['HARBORSHIELD_PORTAL_ORIGIN']?.trim())) blockers.push('portal_address');
  if ((env['HARBORSHIELD_PARTNER_SECRET'] ?? '').length < 32) blockers.push('signing_secret');
  const tenant = env['HARBORSHIELD_CHAT_COMPANY_ID']?.trim().toLowerCase();
  if (!tenant || !uuid.safeParse(tenant).success) blockers.push('company_not_chosen');
  else if (tenant !== companyId.toLowerCase()) blockers.push('other_company');
  return blockers;
}
export const HARBOR_INVITE_ACTIONS = {
  issued: 'harborshield_invite_link_issued', linked: 'harborshield_invite_linked', refused: 'harborshield_invite_refused',
  emailAccepted: 'harborshield_invite_email_accepted', emailFailed: 'harborshield_invite_email_failed', emailBlocked: 'harborshield_invite_email_blocked',
} as const;
export type HarborInviteEvent = { action: string; detail: string | null; at: string };
export type HarborInviteStage = 'not_set_up' | 'not_invited' | 'link_ready' | 'linked' | 'enrolled' | 'ended';
export type HarborInviteEmail = 'not_sent' | 'accepted' | 'failed' | 'blocked';
/** Events belong to one CRM homeowner link (detail starts with its ID), so an older invitation never colours a newer one. */
export function harborInviteStatus(input: { blockers: HarborInviteBlocker[]; linkId: string | null; events: HarborInviteEvent[]; chatState: string | null }): { stage: HarborInviteStage; email: HarborInviteEmail; emailAt: string | null; emailAttempts: number } {
  const A = HARBOR_INVITE_ACTIONS;
  const mine = input.linkId ? input.events.filter(e => (e.detail ?? '').startsWith(input.linkId!)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)) : [];
  const mails = mine.filter(e => e.action === A.emailAccepted || e.action === A.emailFailed || e.action === A.emailBlocked);
  const lastMail = mails[mails.length - 1];
  const email: HarborInviteEmail = !lastMail ? 'not_sent' : lastMail.action === A.emailAccepted ? 'accepted' : lastMail.action === A.emailFailed ? 'failed' : 'blocked';
  const links = mine.filter(e => e.action === A.issued || e.action === A.linked || e.action === A.refused);
  const lastLink = links[links.length - 1];
  const stage: HarborInviteStage = input.chatState === 'stopped' || lastLink?.action === A.refused ? 'ended'
    : input.chatState === 'active' ? 'enrolled'
    : lastLink?.action === A.linked ? 'linked'
    : lastLink ? 'link_ready'
    : input.blockers.length ? 'not_set_up' : 'not_invited';
  return { stage, email, emailAt: lastMail?.at ?? null, emailAttempts: mails.length };
}
