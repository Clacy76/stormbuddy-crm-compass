import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Database, Json } from '@/integrations/supabase/types';
import { harborIds, homeownerReplies, outboundCandidates, pageCursor, type ChatCursor } from '@/lib/harborshield-contract';

const scope = z.object({ companyId: z.string().uuid(), leadId: z.string().min(1).max(100) });
type Db = SupabaseClient<Database>;
/** Everything is read as the signed-in user, so company and lead permissions decide what exists for them. */
async function loadChatBinding(supabase: Db, companyId: string, leadId: string) {
  const { data: property } = await supabase.from('monitored_properties').select('id').eq('company_id', companyId).eq('lead_rec_id', leadId).maybeSingle();
  if (!property) return null;
  const { data: binding } = await supabase.from('harborshield_bindings').select('id,state,external_customer_id').eq('company_id', companyId).eq('property_id', property.id).neq('state', 'revoked').order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (!binding) return null;
  const { data: chat } = await supabase.from('harborshield_chat_links').select('state,started_at,cursor_at,cursor_id,synced_at').eq('binding_id', binding.id).eq('company_id', companyId).maybeSingle();
  return { propertyId: property.id, binding, chat };
}

export const getHarborChatState = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scope.parse(input)).handler(async ({ data, context }) => {
    const { harborChatConfigured } = await import('@/lib/harborshield-adapter.server');
    const configured = harborChatConfigured(data.companyId);
    const found = await loadChatBinding(context.supabase, data.companyId, data.leadId);
    return { configured, state: found?.chat?.state ?? ('not_connected' as const), syncedAt: found?.chat?.synced_at ?? null };
  });

/** Staff action: registers this homeowner with HarborShield 360 and returns HarborShield's own invitation link. No email or text is sent. */
export const connectHarborChat = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scope.parse(input)).handler(async ({ data, context }) => {
    await (await import('@/lib/sandbox.server')).denySandbox(context.userId, 'connectHarborChat', data.companyId);
    const { harborChatConfig, harborChatConfigured, inviteHomeowner } = await import('@/lib/harborshield-adapter.server');
    if (!harborChatConfigured(data.companyId)) throw new Error('HarborShield 360 chat is not set up for this company yet');
    const { data: property } = await context.supabase.from('monitored_properties').select('id').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).maybeSingle();
    const { data: link } = await context.supabase.from('homeowner_links').select('id,email,label').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).is('revoked_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!property || !link) throw new Error('Invite the homeowner from this panel first');
    const prepared = await context.supabase.rpc('prepare_harborshield_binding', { _property: property.id, _link: link.id });
    if (prepared.error || !prepared.data) throw new Error('Not allowed to connect this customer');
    const bindingId = prepared.data;
    const { data: binding } = await context.supabase.from('harborshield_bindings').select('state').eq('id', bindingId).maybeSingle();
    if (!binding || binding.state === 'revoked') throw new Error('This homeowner connection was removed; create a new homeowner invite first');
    const room = await context.supabase.rpc('ensure_direct_room', { _company: data.companyId, _lead: data.leadId });
    if (room.error) throw new Error('Customer chat could not be opened for this lead');
    const ids = harborIds(data.companyId, property.id, link.id);
    const leadRef = `crm:${data.companyId}:l:${data.leadId}`;
    const result = await inviteHomeowner(harborChatConfig(data.companyId), { external_customer_id: ids.homeowner, email: link.email, name: (link.label || 'Homeowner').slice(0, 120), external_tenant_id: data.companyId, external_property_id: ids.property, ...(leadRef.length <= 128 ? { external_lead_id: leadRef } : {}) });
    if (result.state === 'refused') throw new Error('HarborShield 360 refused: the homeowner ended this connection and must authorize it again there');
    if (result.state !== 'delivered') throw new Error('HarborShield 360 did not confirm the invitation. Nothing was changed; try again later');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const existing = await supabaseAdmin.from('harborshield_chat_links').select('state').eq('binding_id', bindingId).maybeSingle();
    const saved = existing.data
      ? (existing.data.state === 'stopped' ? await supabaseAdmin.from('harborshield_chat_links').update({ state: 'invited', updated_at: new Date().toISOString() }).eq('binding_id', bindingId) : { error: null })
      : await supabaseAdmin.from('harborshield_chat_links').insert({ binding_id: bindingId, company_id: data.companyId, state: 'invited' });
    if (saved.error) throw new Error('The invitation exists in HarborShield 360 but could not be recorded here; press Connect again');
    await context.supabase.from('access_audit').insert({ company_id: data.companyId, lead_rec_id: data.leadId, actor: context.userId, action: 'harborshield_chat_invited', detail: bindingId });
    return { state: 'invited' as const, inviteUrl: result.inviteUrl, alreadyLinked: result.status === 'linked' };
  });

type SyncResult = { state: 'not_configured' | 'not_connected' | 'awaiting_homeowner' | 'stopped' | 'error' } | { state: 'active'; received: number; sent: number; undelivered: number };
/** Runs only while a staff member has this lead's Customer chat open: fetches new homeowner replies once each, then sends staff text not yet confirmed. */
export const syncHarborChat = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scope.parse(input)).handler(async ({ data, context }): Promise<SyncResult> => {
    const { harborChatConfig, harborChatConfigured, postChatMessage, readChatMessages } = await import('@/lib/harborshield-adapter.server');
    if (!harborChatConfigured(data.companyId)) return { state: 'not_configured' };
    // Only the lead's one direct Customer chat is ever bridged; internal and group rooms are never read here.
    const { data: room } = await context.supabase.from('project_rooms').select('id').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).eq('kind', 'direct').maybeSingle();
    const found = room ? await loadChatBinding(context.supabase, data.companyId, data.leadId) : null;
    if (!room || !found?.chat) return { state: 'not_connected' };
    if (found.chat.state === 'stopped') return { state: 'stopped' };
    const { binding, chat } = found; const config = harborChatConfig(data.companyId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const stop = async () => { await supabaseAdmin.from('harborshield_chat_links').update({ state: 'stopped', updated_at: new Date().toISOString() }).eq('binding_id', binding.id); return { state: 'stopped' as const }; };

    let cursor: ChatCursor | null = chat.cursor_at && chat.cursor_id ? { at: chat.cursor_at, id: chat.cursor_id } : null;
    let received = 0;
    for (let page = 0; page < 3; page++) {
      const result = await readChatMessages(config, binding.external_customer_id, cursor);
      if (result.state === 'held') return { state: 'not_configured' };
      if (result.state === 'unavailable') return chat.state === 'active' ? stop() : { state: 'awaiting_homeowner' };
      if (result.state === 'failed') return { state: 'error' };
      cursor = pageCursor(result.messages, result.nextCursor, cursor);
      const replies = homeownerReplies(result.messages).map(m => ({ id: m.id, sender_name: m.sender_name ?? '', body: m.body, created_at: m.created_at }));
      const saved = await supabaseAdmin.rpc('harborshield_chat_ingest', { _binding: binding.id, _messages: replies as Json, _cursor_at: cursor?.at ?? null, _cursor_id: cursor?.id ?? null } as unknown as Database['public']['Functions']['harborshield_chat_ingest']['Args']);
      if (saved.error) return { state: 'error' };
      received += saved.data ?? 0;
      if (!result.nextCursor) break;
    }

    const started = chat.started_at;
    const { data: rows } = await context.supabase.from('room_messages').select('id,author_side,author_name,body,created_at,external_message_id').eq('room_id', room.id).eq('author_side', 'contractor').gte('created_at', started).order('created_at', { ascending: true }).limit(200);
    const list = rows ?? [];
    const { data: deliveries } = list.length ? await context.supabase.from('harborshield_chat_deliveries').select('message_id,state,attempts').in('message_id', list.map(r => r.id)) : { data: [] };
    const attempts = new Map((deliveries ?? []).map(d => [d.message_id, d.attempts]));
    let sent = 0; let undelivered = 0;
    for (const row of outboundCandidates(list, deliveries ?? [], started)) {
      const author = list.find(r => r.id === row.id)?.author_name || 'Contractor';
      const result = await postChatMessage(config, { external_customer_id: binding.external_customer_id, external_message_id: row.id, sender_name: author.slice(0, 120), body: row.body.slice(0, 4000) });
      if (result.state === 'held') return { state: 'not_configured' };
      if (result.state === 'gone') return stop();
      const state = result.state === 'delivered' ? 'delivered' : result.state === 'ambiguous' ? 'ambiguous' : 'failed';
      await supabaseAdmin.from('harborshield_chat_deliveries').upsert({ message_id: row.id, company_id: data.companyId, binding_id: binding.id, state, remote_message_id: result.state === 'delivered' ? result.messageId : null, attempts: (attempts.get(row.id) ?? 0) + 1, updated_at: new Date().toISOString() }, { onConflict: 'message_id' });
      if (state === 'delivered') sent++; else undelivered++;
    }
    return { state: 'active', received, sent, undelivered };
  });
