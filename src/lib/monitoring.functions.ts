import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const project = z.object({ companyId: z.string().uuid(), leadId: z.string().min(1).max(100) });
async function denyPropertySandbox(context: { supabase: any; userId: string }, propertyId: string, label: string) {
  const { data: property } = await context.supabase.from('monitored_properties').select('company_id').eq('id', propertyId).maybeSingle();
  if (!property) throw new Error('Property not found or not accessible');
  await (await import('@/lib/sandbox.server')).denySandbox(context.userId, label, property.company_id);
}
export const getPropertyMonitoring = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => project.parse(input)).handler(async ({ data, context }) => {
    const { data: property, error } = await context.supabase.from('monitored_properties').select('*').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).maybeSingle();
    if (error) throw new Error('Could not load property monitoring');
    if (!property) return { property: null, consents: [], events: [] };
    const [consents, events] = await Promise.all([
      context.supabase.from('property_monitoring_consents').select('*').eq('property_id', property.id),
      context.supabase.from('property_storm_events').select('*').eq('property_id', property.id).order('observed_at', { ascending: false }).limit(20),
    ]);
    if (consents.error || events.error) throw new Error('Could not load monitoring history');
    return { property, consents: consents.data ?? [], events: events.data ?? [] };
  });
export const registerMonitoring = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => project.parse(input)).handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "registerMonitoring", data.companyId);
    const result = await context.supabase.rpc('register_monitored_property', { _company: data.companyId, _lead: data.leadId });
    if (result.error) throw new Error('Not allowed to register this property');
    return { propertyId: result.data };
  });
export const setMonitoringConsent = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ propertyId: z.string().uuid(), monitoring: z.boolean(), email: z.boolean(), sms: z.boolean(), call: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "setMonitoringConsent");
    const result = await context.supabase.rpc('set_property_monitoring_consent', { _property: data.propertyId, _monitoring: data.monitoring, _email: data.email, _sms: data.sms, _call: data.call });
    if (result.error) throw new Error('Verified enrolled homeowner required to change consent');
    return { ok: true };
  });
export const confirmMonitoringLocation = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ propertyId: z.string().uuid(), lat: z.number().min(-85).max(85), lng: z.number().min(-180).max(180) }).parse(input))
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "confirmMonitoringLocation");
    const result = await context.supabase.rpc('confirm_monitoring_location', { _property: data.propertyId, _lat: data.lat, _lng: data.lng });
    if (result.error) throw new Error('Enrolled homeowner required to confirm this location');
    return { ok: true };
  });
export const syncMonitoringStorms = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ propertyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "syncMonitoringStorms");
    const result = await context.supabase.rpc('sync_property_storm_events', { _property: data.propertyId });
    if (result.error) throw new Error('Active monitoring consent and a confirmed location are required');
    return { added: result.data };
  });