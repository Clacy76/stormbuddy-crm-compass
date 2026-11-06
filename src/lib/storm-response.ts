import { z } from 'zod';

export const RESPONSE_PROJECTS = { crm: '57bab958-80ba-4682-a74a-cdec72e772d6', homeowner: 'e525c3b1-773f-4a1f-ae4e-6070c024443c', agency: '0a711309-b70b-4e42-a482-f4913cc7c3a0' } as const;
export const PROPOSED_RESPONSE_TIERS = [
  { key: 'email', proposedMonthlyPrice: 99, channels: ['portal', 'email'], booking: false },
  { key: 'sms', proposedMonthlyPrice: 199, channels: ['portal', 'email', 'sms'], booking: false },
  { key: 'voice', proposedMonthlyPrice: 299, channels: ['portal', 'email', 'sms', 'call'], booking: true },
] as const;
export const responseChannel = z.enum(['email', 'sms', 'call', 'portal']);
export const responseEnvelopeSchema = z.object({
  schema_version: z.literal(2), source_project_id: z.literal(RESPONSE_PROJECTS.crm), target_project_id: z.literal(RESPONSE_PROJECTS.homeowner),
  company_id: z.string().uuid(), property_id: z.string().uuid(), binding_id: z.string().uuid(), response_id: z.string().uuid(),
  provider: z.object({ kind: z.literal('contractor'), id: z.string().uuid(), brand: z.string().min(1).max(160), coordinator: z.literal('Stormy'), ai_identified: z.literal(true) }).strict(),
  type: z.enum(['storm.response', 'appointment.snapshot']), channel: z.enum(['email','sms','call','portal']), purpose: z.enum(['storm_safety','inspection_followup','appointment_coordination']),
  data: z.object({ storm_event_id: z.string().uuid(), appointment_id: z.string().max(128).optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), time: z.string().regex(/^\d{2}:\d{2}$/).optional(), timezone: z.string().max(80).optional() }).strict(),
}).strict();
export const responsePurpose = z.enum(['storm_safety', 'inspection_followup', 'appointment_coordination']);
export const workflowSchema = z.object({ companyId: z.string().uuid(), tier: z.enum(['email', 'sms', 'voice']), brand: z.string().trim().min(1).max(160), template: z.string().trim().min(1).max(2000), channels: z.array(responseChannel).min(1).max(4), purpose: responsePurpose }).strict();
export function tierAllows(tier: string, channel: string, booking = false) {
  const found = PROPOSED_RESPONSE_TIERS.find(t => t.key === tier);
  return Boolean(found && (found.channels as readonly string[]).includes(channel) && (!booking || found.booking));
}
export function responseDraft(brand: string, template: string, address: string) {
  return `${brand} · Stormy AI-assisted draft\n${template.replaceAll('{property}', address).replaceAll('{provider}', brand)}\nRadar estimates are not confirmed damage. No insurance coverage or claim decision is being made. Reply preferences remain under your control.`;
}
const uuid = z.string().uuid();
/** Receipts are scoped status, never unrestricted private agent conversations or policy data. */
export const responseReceiptSchema = z.object({
  schema_version: z.literal(2), event_id: uuid, company_id: uuid, property_id: uuid, binding_id: uuid,
  response_id: uuid, external_customer_id: z.string().min(1).max(128), version: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  provider_kind: z.literal('contractor'), source_project_id: z.literal(RESPONSE_PROJECTS.homeowner),
  type: z.enum(['appointment.status', 'message.status', 'document.status']),
  payload: z.object({ status: z.enum(['requested', 'accepted', 'declined', 'cancelled', 'received', 'withdrawn']), remote_record_id: z.string().min(1).max(128), starts_at: z.string().datetime({ offset: true }).optional(), ends_at: z.string().datetime({ offset: true }).optional(), timezone: z.string().min(1).max(80).optional() }).strict(),
}).strict().superRefine((event, ctx) => {
  if (event.type === 'appointment.status' && ['requested', 'accepted'].includes(event.payload.status)) {
    if (!event.payload.starts_at || !event.payload.ends_at || !event.payload.timezone || Date.parse(event.payload.ends_at) <= Date.parse(event.payload.starts_at)) ctx.addIssue({ code: 'custom', message: 'Valid appointment interval and timezone required' });
  }
});
export const DEFAULT_RESPONSE_TEMPLATE = 'Radar indicates possible storm activity near {property}. {provider} can help arrange a roof inspection if you would like one.';