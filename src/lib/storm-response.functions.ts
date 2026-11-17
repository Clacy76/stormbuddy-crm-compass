import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { workflowSchema } from './storm-response';

export const getStormResponse = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const db = context.supabase;
  const member = await db.rpc('is_member', { _company: data.companyId });
  if (!member.data || member.error) throw new Error('Company access required');
  const results = await Promise.all([
    db.from('monitored_properties').select('id,lead_rec_id,address').eq('company_id', data.companyId),
    db.from('property_storm_events').select('id,property_id,observed_at,hail_inches,source').eq('company_id', data.companyId).order('observed_at', { ascending: false }).limit(100),
    db.from('storm_response_workflows').select('*').eq('company_id', data.companyId).maybeSingle(),
    db.from('storm_response_queue').select('*').eq('company_id', data.companyId).order('created_at', { ascending: false }).limit(100),
    db.from('storm_response_receipts').select('*').eq('company_id', data.companyId).order('received_at', { ascending: false }).limit(100),
    db.from('first_on_door_entitlements').select('active,environment,payment_verified,tier,valid_until').eq('company_id', data.companyId).maybeSingle(),
    db.rpc('has_internal_tool_access', { _company: data.companyId, _tool: 'first_on_the_door' }),
  ]);
  if (results.some(r => r.error)) throw new Error('Could not load storm response records');
  return { properties: results[0].data ?? [], storms: results[1].data ?? [], workflow: results[2].data, queue: results[3].data ?? [], receipts: results[4].data ?? [], entitlement: results[5].data, internalDemo: results[6].data === true, outboundEnabled: false as const };
});
export const saveStormWorkflow = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => workflowSchema.parse(input)).handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "saveStormWorkflow", data.companyId);
  const result = await context.supabase.rpc('save_storm_response_workflow', { _company: data.companyId, _tier: data.tier, _brand: data.brand, _template: data.template, _channels: data.channels, _purpose: data.purpose });
  if (result.error) throw new Error('Workflow rejected; owner access and valid channels required');
  return { saved: true, deliveryEnabled: false };
});
export const prepareStormResponse = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => z.object({ stormId: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const { data: storm } = await context.supabase.from('property_storm_events').select('company_id').eq('id', data.stormId).maybeSingle();
  if (!storm) throw new Error('Storm event not found or not accessible');
  await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "prepareStormResponse", storm.company_id);
  const result = await context.supabase.rpc('prepare_storm_response', { _storm: data.stormId });
  if (result.error) throw new Error('Preparation requires lead edit access, an owner-saved workflow and a HarborShield property binding');
  return result.data;
});
export const cancelStormResponse = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => z.object({ responseId: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc('cancel_storm_response', { _response: data.responseId });
  if (result.error) throw new Error('Could not cancel response');
  return { cancelled: true };
});
export const confirmResponseAppointment = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => z.object({ eventId: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const { data: event } = await context.supabase.from('storm_response_receipts').select('company_id').eq('event_id', data.eventId).maybeSingle();
  if (!event) throw new Error('Response event not found or not accessible');
  await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "confirmResponseAppointment", event.company_id);
  const result = await context.supabase.rpc('confirm_storm_response_appointment', { _event: data.eventId });
  if (result.error) throw new Error('Appointment not saved: check consent, permissions, latest request and calendar conflicts');
  return { appointmentId: result.data, sync: 'held' };
});