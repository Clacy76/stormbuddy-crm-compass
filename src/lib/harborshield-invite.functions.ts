import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { HARBOR_INVITE_ACTIONS as A, harborIds, harborInviteBlockers, harborInviteStatus, validPortalOrigin, type HarborInviteBlocker, type HarborInviteEmail, type HarborInviteEvent, type HarborInviteStage } from '@/lib/harborshield-contract';

const scope = z.object({ companyId: z.string().uuid(), leadId: z.string().min(1).max(100) });
const issueInput = scope.extend({ email: z.string().trim().toLowerCase().email().max(320), label: z.string().max(200), address: z.string().max(300), send: z.boolean() });
const ACTIONS = Object.values(A);

export type HarborInviteState = { blockers: HarborInviteBlocker[]; stage: HarborInviteStage; email: HarborInviteEmail; emailAt: string | null; invitedEmail: string | null; portalOrigin: string | null };
export type HarborInviteResult =
  | { ok: false; reason: 'not_set_up'; blockers: HarborInviteBlocker[] }
  | { ok: false; reason: 'refused' | 'unconfirmed' | 'untrusted_link' }
  | { ok: true; stage: 'linked'; portalOrigin: string }
  | { ok: true; stage: 'link_ready'; inviteUrl: string; email: HarborInviteEmail; emailNote: string | null };

/** Status for one lead. Missing settings are named by kind only; no setting value, token or link is returned. */
export const getHarborInviteState = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scope.parse(input)).handler(async ({ data, context }): Promise<HarborInviteState> => {
    const blockers = harborInviteBlockers(data.companyId, process.env);
    const portalOrigin = validPortalOrigin(process.env['HARBORSHIELD_PORTAL_ORIGIN']?.trim());
    const none: HarborInviteState = { blockers, stage: blockers.length ? 'not_set_up' : 'not_invited', email: 'not_sent', emailAt: null, invitedEmail: null, portalOrigin };
    // Read as the signed-in user first: no visible lead means no status.
    const { data: lead } = await context.supabase.from('crm_records').select('rec_id').eq('company_id', data.companyId).eq('kind', 'leads').eq('rec_id', data.leadId).maybeSingle();
    if (!lead) return none;
    const { data: link } = await context.supabase.from('homeowner_links').select('id,email').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).is('revoked_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!link) return none;
    const { data: property } = await context.supabase.from('monitored_properties').select('id').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).maybeSingle();
    const { data: binding } = property ? await context.supabase.from('harborshield_bindings').select('id').eq('company_id', data.companyId).eq('property_id', property.id).eq('homeowner_link_id', link.id).maybeSingle() : { data: null };
    const { data: chat } = binding ? await context.supabase.from('harborshield_chat_links').select('state').eq('binding_id', binding.id).eq('company_id', data.companyId).maybeSingle() : { data: null };
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: rows } = await supabaseAdmin.from('access_audit').select('action,detail,at').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).in('action', ACTIONS).order('at', { ascending: false }).limit(100);
    const events: HarborInviteEvent[] = (rows ?? []).map(r => ({ action: r.action, detail: r.detail, at: r.at }));
    const status = harborInviteStatus({ blockers, linkId: link.id, events, chatState: chat?.state ?? null });
    return { blockers, stage: status.stage, email: status.email, emailAt: status.emailAt, invitedEmail: link.email, portalOrigin };
  });

/**
 * Staff action behind "Send invitation" and "Copy HarborShield link". The link always comes from HarborShield 360's
 * signed invite service for this company, lead and homeowner; a Storm Buddy sign-in link is never substituted.
 */
export const issueHarborInvite = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => issueInput.parse(input)).handler(async ({ data, context }): Promise<HarborInviteResult> => {
    await (await import('@/lib/sandbox.server')).denySandbox(context.userId, 'issueHarborInvite', data.companyId);
    const blockers = harborInviteBlockers(data.companyId, process.env);
    if (blockers.length) return { ok: false, reason: 'not_set_up', blockers };
    const { harborChatConfig, inviteHomeowner } = await import('@/lib/harborshield-adapter.server');
    const supabase = context.supabase;

    // Every step below runs as the signed-in user, so the database decides whether they may edit this lead.
    const registered = await supabase.rpc('register_monitored_property', { _company: data.companyId, _lead: data.leadId });
    if (registered.error || !registered.data) throw new Error('Not allowed to invite this homeowner');
    const propertyId = registered.data;
    const currentLink = () => supabase.from('homeowner_links').select('id,email,label').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).is('revoked_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    let { data: link } = await currentLink();
    if (!link || link.email !== data.email) {
      // A different email is a different person: start a new homeowner record instead of re-pointing the old one. Its Storm Buddy token is discarded unseen.
      const created = await supabase.rpc('create_homeowner_invite', { _company: data.companyId, _lead: data.leadId, _email: data.email, _label: data.label, _address: data.address });
      if (created.error) throw new Error('Not allowed to invite this homeowner');
      link = (await currentLink()).data;
    }
    if (!link || link.email !== data.email) throw new Error('The homeowner record could not be prepared; try again');
    const prepared = await supabase.rpc('prepare_harborshield_binding', { _property: propertyId, _link: link.id });
    if (prepared.error || !prepared.data) throw new Error('Not allowed to connect this customer');
    const bindingId = prepared.data;
    const { data: binding } = await supabase.from('harborshield_bindings').select('state').eq('id', bindingId).maybeSingle();
    if (!binding || binding.state === 'revoked') throw new Error('This homeowner connection was removed; enter the email again to start a new one');
    const room = await supabase.rpc('ensure_direct_room', { _company: data.companyId, _lead: data.leadId });
    if (room.error) throw new Error('Customer chat could not be opened for this lead');

    const record = async (action: string, extra = '') => { await supabase.from('access_audit').insert({ company_id: data.companyId, lead_rec_id: data.leadId, actor: context.userId, action, detail: `${link.id}${extra}` }); };
    const ids = harborIds(data.companyId, propertyId, link.id);
    const leadRef = `crm:${data.companyId}:l:${data.leadId}`;
    const config = harborChatConfig(data.companyId);
    const result = await inviteHomeowner(config, { external_customer_id: ids.homeowner, email: link.email, name: (link.label || 'Homeowner').slice(0, 120), external_tenant_id: data.companyId, external_property_id: ids.property, ...(leadRef.length <= 128 ? { external_lead_id: leadRef } : {}) });
    if (result.state === 'held') return { ok: false, reason: 'not_set_up', blockers: harborInviteBlockers(data.companyId, process.env) };
    if (result.state === 'refused') { await record(A.refused); return { ok: false, reason: 'refused' }; }
    if (result.state === 'untrusted') return { ok: false, reason: 'untrusted_link' };
    if (result.state !== 'delivered') return { ok: false, reason: 'unconfirmed' };

    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const existing = await supabaseAdmin.from('harborshield_chat_links').select('state').eq('binding_id', bindingId).maybeSingle();
    const saved = existing.data
      ? (existing.data.state === 'stopped' ? await supabaseAdmin.from('harborshield_chat_links').update({ state: 'invited', updated_at: new Date().toISOString() }).eq('binding_id', bindingId) : { error: null })
      : await supabaseAdmin.from('harborshield_chat_links').insert({ binding_id: bindingId, company_id: data.companyId, state: 'invited' });
    if (saved.error) throw new Error('HarborShield 360 has the invitation but it could not be recorded here; try again');

    const { data: history } = await supabaseAdmin.from('access_audit').select('action,detail,at').eq('company_id', data.companyId).eq('lead_rec_id', data.leadId).in('action', ACTIONS).like('detail', `${link.id}%`).order('at', { ascending: false }).limit(100);
    const before = harborInviteStatus({ blockers: [], linkId: link.id, events: history ?? [], chatState: null });
    if (!result.inviteUrl) {
      // HarborShield reports the homeowner already claimed this invitation with their verified email: no new link exists or is needed.
      if (before.stage !== 'linked') await record(A.linked);
      return { ok: true, stage: 'linked', portalOrigin: validPortalOrigin(config.origin) ?? '' };
    }
    await record(A.issued);
    if (!data.send) return { ok: true, stage: 'link_ready', inviteUrl: result.inviteUrl, email: before.email, emailNote: null };

    // One email per press: the attempt number makes a double-click the same send, and a later "Send again" a new one.
    let email: HarborInviteEmail = 'failed';
    let emailNote: string | null = 'The email service did not accept the invitation email. Copy the HarborShield link and send it yourself, or try again.';
    try {
      const { data: company } = await supabase.from('companies').select('name').eq('id', data.companyId).maybeSingle();
      const { sendTemplateEmail } = await import('@/lib/email-templates/send-email');
      const companyName = company?.name?.trim() || 'Your contractor';
      const sent = await sendTemplateEmail('harborshield-invite', link.email, {
        templateData: { companyName, homeownerName: link.label || '', link: result.inviteUrl, email: link.email, expires: new Date(Date.now() + 14 * 86400000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) },
        idempotencyKey: `harborshield-invite-${link.id}-${before.emailAttempts + 1}`,
        fromName: `${companyName} via HarborShield 360`,
      });
      if (sent.sent) { email = 'accepted'; emailNote = null; await record(A.emailAccepted); }
      else { email = 'blocked'; emailNote = 'This address has opted out of or bounced Storm Buddy email, so nothing was sent. Share the HarborShield link directly only if the homeowner wants it.'; await record(A.emailBlocked); }
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string' ? error.code.slice(0, 60) : 'unknown';
      console.error('HarborShield invitation email was not accepted', code);
      await record(A.emailFailed, `:${code}`);
    }
    return { ok: true, stage: 'link_ready', inviteUrl: result.inviteUrl, email, emailNote };
  });
