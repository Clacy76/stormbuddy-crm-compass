import { describe, expect, it, vi } from 'vitest';
import { callbackSchema, harborIds, harborSignature, signaturesEqual, validPartnerTimestamp, validPortalOrigin } from './harborshield-contract';
import { sendRenquest } from './harborshield-adapter.server';
const company = '11111111-1111-4111-8111-111111111111'; const property = '22222222-2222-4222-8222-222222222222'; const link = '33333333-3333-4333-8333-333333333333';
describe('HarborShield integration contract', () => {
  it('namespaces all IDs by tenant within provider limits', () => { const ids = harborIds(company, property, link); expect(ids.homeowner).toBe(`crm:${company}:h:${link}`); expect(Object.values(ids).every(v => v.length <= 128)).toBe(true); expect(harborIds(link, property, link).homeowner).not.toBe(ids.homeowner); });
  it('rejects malformed IDs', () => expect(() => harborIds('wrong', property, link)).toThrow());
  it('rejects NaN and stale timestamps', () => { expect(validPartnerTimestamp('NaN', 1793935800000)).toBe(false); expect(validPartnerTimestamp('1793935800000', 1793936100001)).toBe(false); expect(validPartnerTimestamp('1793935800000', 1793935800000)).toBe(true); });
  it('requires HTTPS origin with no credentials or path', () => { expect(validPortalOrigin('http://example.com')).toBeNull(); expect(validPortalOrigin('https://user:pass@example.com')).toBeNull(); expect(validPortalOrigin('https://example.com/api')).toBeNull(); expect(validPortalOrigin('https://example.com')).toBe('https://example.com'); });
  it('signature covers exact body and destination path', async () => { const a = await harborSignature('synthetic-test-key', '1793935800000', 'POST', '/events', '{}'); const b = await harborSignature('synthetic-test-key', '1793935800000', 'POST', '/other', '{}'); expect(signaturesEqual(a, a)).toBe(true); expect(signaturesEqual(a, b)).toBe(false); expect(signaturesEqual(a, 'bad')).toBe(false); });
  it('rejects fabricated callback types and missing tenant scope', () => expect(callbackSchema.safeParse({ type: 'send.sms' }).success).toBe(false));
  it('does not make requests without verified configuration', async () => { const fetcher = vi.fn(); expect((await sendRenquest({ syncEnabled: false, deployedAuthVerified: false }, 'invite', {}, fetcher)).state).toBe('held'); expect(fetcher).not.toHaveBeenCalled(); });
  it('never retries ambiguous results', async () => { const fetcher = vi.fn().mockRejectedValue(new Error('timeout')); const result = await sendRenquest({ origin: 'https://example.com', secret: 'synthetic-only-test-secret-32-characters', tenantId: company, syncEnabled: true, deployedAuthVerified: true }, 'project', {}, fetcher); expect(result.state).toBe('ambiguous'); expect(fetcher).toHaveBeenCalledTimes(1); });
});
import { harborChatConfig, harborChatConfigured, postChatMessage, readChatMessages } from './harborshield-adapter.server';
import { homeownerReplies, outboundCandidates, pageCursor } from './harborshield-contract';
describe('HarborShield customer chat bridge', () => {
  const env = { HARBORSHIELD_PORTAL_ORIGIN: 'https://portal.example.com', HARBORSHIELD_PARTNER_SECRET: 'synthetic-only-test-secret-32-characters', HARBORSHIELD_CHAT_COMPANY_ID: company };
  const customer = `crm:${company}:h:${link}`; const msg = '44444444-4444-4444-8444-444444444444';
  const reply = (over: Record<string, unknown> = {}) => ({ id: '55555555-5555-4555-8555-555555555555', sender_type: 'homeowner', sender_name: 'Pat Example', body: 'Thursday works', origin: 'harborshield', external_message_id: 'x', created_at: '2026-12-02T10:00:00+00:00', ...over });
  const ok = (body: unknown, status = 200) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

  it('stays off without settings, and for every company other than the one named', async () => {
    expect(harborChatConfigured(company, {})).toBe(false);
    expect(harborChatConfigured(link, env)).toBe(false);
    expect(harborChatConfigured(company, { ...env, HARBORSHIELD_PARTNER_SECRET: 'short' })).toBe(false);
    expect(harborChatConfigured(company, env)).toBe(true);
    const fetcher = vi.fn();
    expect((await postChatMessage(harborChatConfig(link, env), { external_customer_id: customer, external_message_id: msg, sender_name: 'Sam', body: 'Hi' }, fetcher)).state).toBe('held');
    expect((await readChatMessages(harborChatConfig(link, env), customer, null, fetcher)).state).toBe('held');
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('sends the company identity and a signature over the exact path and body', async () => {
    const fetcher = ok({ message_id: 'remote-1', duplicate: false });
    const result = await postChatMessage(harborChatConfig(company, env), { external_customer_id: customer, external_message_id: msg, sender_name: 'Sam', body: 'Hi' }, fetcher);
    expect(result).toEqual({ state: 'delivered', messageId: 'remote-1', duplicate: false });
    const [url, init] = fetcher.mock.calls[0] as [string, { headers: Record<string, string>; body: string }];
    expect(url).toBe('https://portal.example.com/api/public/renquest/v1/messages');
    expect(init.headers['x-renquest-tenant']).toBe(company); expect(init.headers['x-renquest-partner']).toBe('stormbuddy');
    expect(init.headers['x-renquest-signature']).toBe(await harborSignature(env.HARBORSHIELD_PARTNER_SECRET, init.headers['x-renquest-timestamp'] ?? '', 'POST', '/api/public/renquest/v1/messages', init.body));
    expect(JSON.parse(init.body)).toMatchObject({ sender_type: 'contractor', external_message_id: msg });
  });
  it('resends with the same message ID, so the portal can drop the duplicate', async () => {
    const fetcher = ok({ message_id: 'remote-1', duplicate: true });
    const message = { external_customer_id: customer, external_message_id: msg, sender_name: 'Sam', body: 'Hi' };
    await postChatMessage(harborChatConfig(company, env), message, fetcher);
    const again = await postChatMessage(harborChatConfig(company, env), message, ok({ message_id: 'remote-1', duplicate: true }));
    expect(again).toMatchObject({ state: 'delivered', duplicate: true });
    expect(JSON.parse((fetcher.mock.calls[0] as [string, { body: string }])[1].body).external_message_id).toBe(msg);
  });
  it('treats a revoked or unknown customer as ended, in both directions', async () => {
    expect((await postChatMessage(harborChatConfig(company, env), { external_customer_id: customer, external_message_id: msg, sender_name: 'Sam', body: 'Hi' }, ok({ error: 'unknown customer; invite first' }, 404))).state).toBe('gone');
    expect((await readChatMessages(harborChatConfig(company, env), customer, null, ok({ error: 'unavailable' }, 403))).state).toBe('unavailable');
  });
  it('signs the read path including its query and cursor', async () => {
    const fetcher = ok({ conversation_id: 'c', messages: [reply()], next_cursor: null });
    const result = await readChatMessages(harborChatConfig(company, env), customer, { at: '2026-12-02T09:00:00+00:00', id: msg }, fetcher);
    expect(result.state).toBe('ok');
    const [url, init] = fetcher.mock.calls[0] as [string, { headers: Record<string, string> }];
    const path = url.replace('https://portal.example.com', '');
    expect(path).toContain('cursor_id=' + msg);
    expect(init.headers['x-renquest-signature']).toBe(await harborSignature(env.HARBORSHIELD_PARTNER_SECRET, init.headers['x-renquest-timestamp'] ?? '', 'GET', path, ''));
  });
  it('copies only what the homeowner wrote in the portal, never our own echoes', () => {
    const page = [reply(), reply({ id: '66666666-6666-4666-8666-666666666666', sender_type: 'contractor', origin: 'stormbuddy' }), reply({ id: '77777777-7777-4777-8777-777777777777', origin: 'koreklient', sender_type: 'agent' }), reply({ id: '88888888-8888-4888-8888-888888888888', body: '  ' })];
    expect(homeownerReplies(page).map(m => m.id)).toEqual(['55555555-5555-4555-8555-555555555555']);
    expect(pageCursor(page, null, null)).toEqual({ at: '2026-12-02T10:00:00+00:00', id: '88888888-8888-4888-8888-888888888888' });
    expect(pageCursor([], null, { at: 'a', id: 'b' })).toEqual({ at: 'a', id: 'b' });
  });
  it('sends only unconfirmed staff text written after the connection started', () => {
    const row = (id: string, over: Record<string, unknown> = {}) => ({ id, author_side: 'contractor', body: 'Hello', created_at: '2026-12-02T12:00:00Z', external_message_id: null, ...over });
    const rows = [row('a'), row('b', { author_side: 'homeowner' }), row('c', { external_message_id: 'remote' }), row('d', { body: '' }), row('e', { created_at: '2026-12-01T12:00:00Z' }), row('f'), row('g'), row('h')];
    const deliveries = [{ message_id: 'f', state: 'delivered', attempts: 1 }, { message_id: 'g', state: 'failed', attempts: 5 }, { message_id: 'h', state: 'ambiguous', attempts: 2 }];
    expect(outboundCandidates(rows, deliveries, '2026-12-02T00:00:00Z').map(r => r.id)).toEqual(['a', 'h']);
  });
});
import { inviteHomeowner } from './harborshield-adapter.server';
import { HARBOR_INVITE_ACTIONS, harborInviteBlockers, harborInviteStatus, validHarborInviteUrl } from './harborshield-contract';
import { TEMPLATES } from './email-templates/registry';
describe('HarborShield 360 homeowner invitation', () => {
  const env = { HARBORSHIELD_PORTAL_ORIGIN: 'https://portal.example.com', HARBORSHIELD_PARTNER_SECRET: 'synthetic-only-test-secret-32-characters', HARBORSHIELD_CHAT_COMPANY_ID: company };
  const token = 'ab'.repeat(24);
  const payload = { external_customer_id: `crm:${company}:h:${link}`, email: 'pat@example.com', name: 'Pat Example', external_tenant_id: company, external_property_id: `crm:${company}:p:${property}` };
  const ok = (body: unknown, status = 200) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  const A = HARBOR_INVITE_ACTIONS;
  const at = (n: number) => `2026-12-02T10:0${n}:00Z`;

  it('accepts only the HarborShield invitation page on the configured address', () => {
    const origin = 'https://portal.example.com';
    expect(validHarborInviteUrl(`${origin}/invite/${token}`, origin)).toBe(`${origin}/invite/${token}`);
    expect(validHarborInviteUrl(`https://newlook.stormbuddy.co/join/${token}`, origin)).toBeNull();
    expect(validHarborInviteUrl(`https://evil.example/invite/${token}`, origin)).toBeNull();
    expect(validHarborInviteUrl(`${origin}/auth?next=/invite/${token}`, origin)).toBeNull();
    expect(validHarborInviteUrl(`${origin}/invite/${token}?next=//evil.example`, origin)).toBeNull();
    expect(validHarborInviteUrl(`http://portal.example.com/invite/${token}`, origin)).toBeNull();
    expect(validHarborInviteUrl(`${origin}/invite/${token}`, undefined)).toBeNull();
  });
  it('names each missing setting and stays off for any other company', () => {
    expect(harborInviteBlockers(company, env)).toEqual([]);
    expect(harborInviteBlockers(company, {})).toEqual(['portal_address', 'signing_secret', 'company_not_chosen']);
    expect(harborInviteBlockers(company, { ...env, HARBORSHIELD_PARTNER_SECRET: 'short' })).toEqual(['signing_secret']);
    expect(harborInviteBlockers(property, env)).toEqual(['other_company']);
  });
  it('makes no request while a setting is missing', async () => {
    const fetcher = vi.fn();
    const { HARBORSHIELD_PARTNER_SECRET: _omit, ...withoutSecret } = env;
    expect((await inviteHomeowner(harborChatConfig(company, withoutSecret), payload, fetcher)).state).toBe('held');
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('signs the invite for this company and returns the HarborShield link', async () => {
    const fetcher = ok({ link_id: 'remote-link', status: 'pending', invite_url: `https://portal.example.com/invite/${token}` });
    const result = await inviteHomeowner(harborChatConfig(company, env), payload, fetcher);
    expect(result).toMatchObject({ state: 'delivered', status: 'pending', inviteUrl: `https://portal.example.com/invite/${token}` });
    const [url, init] = fetcher.mock.calls[0] as [string, { body: string; headers: Record<string, string> }];
    expect(url).toBe('https://portal.example.com/api/public/renquest/v1/customers/invite');
    expect(init.headers['x-renquest-partner']).toBe('stormbuddy');
    expect(init.headers['x-renquest-tenant']).toBe(company);
    expect(init.headers['x-renquest-signature']).toBe(await harborSignature(env.HARBORSHIELD_PARTNER_SECRET, init.headers['x-renquest-timestamp'] ?? '', 'POST', '/api/public/renquest/v1/customers/invite', init.body));
    expect(JSON.parse(init.body)).toEqual(payload);
  });
  it('never passes on a link from another address or a Storm Buddy sign-in link', async () => {
    expect((await inviteHomeowner(harborChatConfig(company, env), payload, ok({ link_id: 'x', status: 'pending', invite_url: `https://evil.example/invite/${token}` }))).state).toBe('untrusted');
    expect((await inviteHomeowner(harborChatConfig(company, env), payload, ok({ link_id: 'x', status: 'pending', invite_url: `https://newlook.stormbuddy.co/join/${token}` }))).state).toBe('untrusted');
    expect((await inviteHomeowner(harborChatConfig(company, env), payload, ok({ link_id: 'x', status: 'pending', invite_url: null }))).state).toBe('ambiguous');
  });
  it('reports an already linked homeowner without a link, and a homeowner-ended connection as refused', async () => {
    expect(await inviteHomeowner(harborChatConfig(company, env), payload, ok({ link_id: 'x', status: 'linked', invite_url: null }))).toMatchObject({ state: 'delivered', status: 'linked', inviteUrl: null });
    expect((await inviteHomeowner(harborChatConfig(company, env), payload, ok({ error: 'connection revoked' }, 403))).state).toBe('refused');
    expect((await inviteHomeowner(harborChatConfig(company, env), payload, ok({ error: 'unknown partner' }, 401))).state).toBe('failed');
  });
  it('keeps pending, accepted, failed, blocked and linked states apart', () => {
    const status = (events: { action: string; detail: string; at: string }[], chatState: string | null = null, blockers: ReturnType<typeof harborInviteBlockers> = []) => harborInviteStatus({ blockers, linkId: link, events, chatState });
    expect(status([], null, ['signing_secret'])).toMatchObject({ stage: 'not_set_up', email: 'not_sent' });
    expect(status([])).toMatchObject({ stage: 'not_invited', email: 'not_sent', emailAttempts: 0 });
    expect(status([{ action: A.issued, detail: link, at: at(1) }])).toMatchObject({ stage: 'link_ready', email: 'not_sent' });
    expect(status([{ action: A.issued, detail: link, at: at(1) }, { action: A.emailAccepted, detail: link, at: at(2) }])).toMatchObject({ stage: 'link_ready', email: 'accepted', emailAt: at(2), emailAttempts: 1 });
    expect(status([{ action: A.emailAccepted, detail: link, at: at(2) }, { action: A.issued, detail: link, at: at(1) }, { action: A.emailFailed, detail: `${link}:domain_not_verified`, at: at(3) }])).toMatchObject({ stage: 'link_ready', email: 'failed', emailAttempts: 2 });
    expect(status([{ action: A.issued, detail: link, at: at(1) }, { action: A.emailBlocked, detail: link, at: at(2) }]).email).toBe('blocked');
    expect(status([{ action: A.issued, detail: link, at: at(1) }, { action: A.emailAccepted, detail: link, at: at(2) }, { action: A.linked, detail: link, at: at(3) }])).toMatchObject({ stage: 'linked', email: 'accepted' });
    expect(status([{ action: A.linked, detail: link, at: at(3) }], 'active').stage).toBe('enrolled');
    expect(status([{ action: A.issued, detail: link, at: at(1) }, { action: A.refused, detail: link, at: at(2) }]).stage).toBe('ended');
    expect(status([{ action: A.linked, detail: link, at: at(3) }], 'stopped').stage).toBe('ended');
  });
  it('an accepted email is never shown as a verified homeowner, and an older invitation never colours a new one', () => {
    expect(harborInviteStatus({ blockers: [], linkId: link, events: [{ action: A.emailAccepted, detail: link, at: at(1) }], chatState: null }).stage).toBe('not_invited');
    expect(harborInviteStatus({ blockers: [], linkId: link, events: [{ action: A.linked, detail: property, at: at(1) }, { action: A.emailAccepted, detail: property, at: at(2) }], chatState: null })).toMatchObject({ stage: 'not_invited', email: 'not_sent' });
  });
  it('registers the invitation email with a HarborShield subject', () => {
    const entry = TEMPLATES['harborshield-invite'];
    expect(entry).toBeDefined();
    expect(typeof entry?.subject === 'function' ? entry.subject({ companyName: 'Example Roofing' }) : entry?.subject).toBe('Example Roofing invited you to HarborShield 360');
  });
});
