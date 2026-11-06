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