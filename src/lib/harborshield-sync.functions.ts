import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { harborIds } from '@/lib/harborshield-contract';
import type { Json } from '@/integrations/supabase/types';
import { customerStages, normalizeRoadmap } from '@/lib/roadmap';
const scope = z.object({ companyId: z.string().uuid(), leadId: z.string().min(1).max(100) });
export const prepareHarborSync = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scope.parse(input)).handler(async ({ data, context }) => { await (await import("@/lib/sandbox.server")).denySandbox(context.userId, "prepareHarborSync", data.companyId);
    const { data: property } = await context.supabase.from('monitored_properties').select('*').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).maybeSingle();
    const { data: link } = await context.supabase.from('homeowner_links').select('id,label,accepted_at').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).is('revoked_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!property || !link) throw new Error('Register the property and create a homeowner invitation first');
    const binding = await context.supabase.rpc('prepare_harborshield_binding', { _property: property.id, _link: link.id });
    if (binding.error || !binding.data) throw new Error('Not allowed to prepare this property connection');
    const ids = harborIds(data.companyId, property.id, link.id);
    const bindingId = binding.data;
    const [roadmap, documents, rooms, storms] = await Promise.all([
      context.supabase.from('project_roadmaps').select('stages,updates,updated_at').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).maybeSingle(),
      context.supabase.from('shared_items').select('id,name,category,created_at').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).eq('from_homeowner', false),
      context.supabase.from('project_rooms').select('id').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).eq('kind', 'direct'),
      context.supabase.from('property_storm_events').select('id,source,observed_at,hail_inches').eq('property_id', property.id),
    ]);
    if (roadmap.error || documents.error || rooms.error || storms.error) throw new Error('Could not prepare authorized sharing snapshot');
    const queue = async (key: string, type: string, payload: Record<string, unknown>) => {
      const result = await context.supabase.rpc('queue_harborshield_event', { _binding: bindingId, _key: key, _type: type, _payload: payload as Json });
      if (result.error) throw new Error('Could not hold this sharing event');
      return result.data;
    };
    const events = [];
    events.push(await queue('invite-v1', 'invitation.prepared', { ids, property_id: property.id, homeowner_link_id: link.id }));
    const stamp = roadmap.data?.updated_at ?? property.created_at;
    events.push(await queue(`project:${stamp}`, 'project.snapshot', { ids, title: property.address, version: Date.parse(stamp), stages: customerStages(normalizeRoadmap(roadmap.data?.stages)), timeline_url: '/home', local_enrolled: Boolean(link.accepted_at) }));
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(documents.data ?? []))));
    const documentVersion = [...digest].map(b => b.toString(16).padStart(2, '0')).join('');
    events.push(await queue(`documents:${documentVersion}`, 'document.manifest', { ids, documents: documents.data ?? [], policy: 'metadata only; no file paths or public URLs' }));
    events.push(await queue('chat-binding-v1', 'chat.manifest', { ids, room_ids: rooms.data?.map(r => r.id) ?? [], policy: 'no message bodies; canonical conversation contract pending' }));
    for (const storm of storms.data ?? []) events.push(await queue(`storm:${storm.id}`, 'storm.detected', { ids, storm_event_id: `crm:${data.companyId}:s:${storm.id}`, ...storm, provenance: 'radar estimate; product time, not confirmed damage' }));
    return { state: 'held' as const, events: events.length, bindingId: binding.data };
  });
export const getHarborSyncState = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scope.parse(input)).handler(async ({ data, context }) => {
    const { data: property } = await context.supabase.from('monitored_properties').select('id').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).maybeSingle();
    if (!property) return { bindings: [], events: [], gates: [], outreachAllowed: false };
    const bindings = await context.supabase.from('harborshield_bindings').select('id,state,monitoring,email,sms,call,remote_version').eq('property_id', property.id).eq('company_id', data.companyId);
    if (bindings.error) throw new Error('Could not load HarborShield connection');
    const ids = (bindings.data ?? []).map(b => b.id);
    const events = ids.length ? await context.supabase.from('harborshield_outbox').select('id,event_type,state,receipt_id,created_at').in('binding_id', ids).order('created_at', { ascending: false }).limit(30) : { data: [], error: null };
    if (events.error) throw new Error('Could not load sharing history');
    const gates = await Promise.all((bindings.data ?? []).map(async binding => {
      const checks = await Promise.all((['email', 'sms', 'call', 'portal'] as const).map(async channel => {
        const result = await context.supabase.rpc('harborshield_outreach_eligibility', { _binding: binding.id, _channel: channel });
        if (result.error) throw new Error('Could not verify storm automation safeguards');
        const value = result.data;
        const reasons = value && typeof value === 'object' && !Array.isArray(value) && Array.isArray(value['reasons'])
          ? value['reasons'].filter((reason): reason is string => typeof reason === 'string') : ['verification_required'];
        return { channel, reasons };
      }));
      return { bindingId: binding.id, checks };
    }));
    return { bindings: bindings.data ?? [], events: events.data ?? [], gates, outreachAllowed: false };
  });