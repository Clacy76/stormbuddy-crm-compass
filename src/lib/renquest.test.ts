import { describe, it, expect } from 'vitest';
import { callHub, introspectionMatches, reqSig, respSig, validateAccessRequest, verifyIncoming, newNonce, type AccessRequest } from './renquest';
const cfg = { keyId: 'rq_test', secret: 's3cret', hub: 'https://hub.example' };
const origin = 'https://newlook.stormbuddy.co';
async function signed(body: string, o: { ts?: number; nonce?: string; secret?: string; key?: string } = {}) {
  const ts = String(o.ts ?? Date.now()), nonce = o.nonce ?? newNonce();
  return new Headers({ 'x-rq-key': o.key ?? cfg.keyId, 'x-rq-ts': ts, 'x-rq-nonce': nonce, 'x-rq-sig': await reqSig(o.secret ?? cfg.secret, ts, nonce, body) });
}
const store = () => { const seen = new Set<string>(); return async (n: string) => (seen.has(n) ? false : (seen.add(n), true)); };
const req = (p: Partial<AccessRequest> = {}): AccessRequest => ({ request_id: 'r1', idempotency_key: 'i1', action: 'grant', email: 'a@x.com', role: 'admin', tenant: 'all',
  actor: { user_id: 'u1', email: 'curtis@x.com', aal: 'aal2' }, issued_at: new Date().toISOString(), expires_at: new Date(Date.now() + 60000).toISOString(), audience: origin, issuer: 'renquest-command-center', ...p });

describe('signature verification', () => {
  it('accepts a valid request', async () => { expect((await verifyIncoming(await signed('{}'), '{}', cfg, store())).ok).toBe(true); });
  it('rejects bad signature', async () => { expect(await verifyIncoming(await signed('{}', { secret: 'x' }), '{}', cfg, store())).toMatchObject({ ok: false, error: 'bad signature' }); });
  it('rejects tampered body', async () => { expect((await verifyIncoming(await signed('{}'), '{"a":1}', cfg, store())).ok).toBe(false); });
  it('rejects timestamps older than 5 minutes', async () => { expect(await verifyIncoming(await signed('{}', { ts: Date.now() - 301000 }), '{}', cfg, store())).toMatchObject({ error: 'expired timestamp' }); });
  it('rejects replayed nonce', async () => { const s = store(), h = await signed('{}'); await verifyIncoming(h, '{}', cfg, s); expect(await verifyIncoming(h, '{}', cfg, s)).toMatchObject({ error: 'replayed nonce' }); });
  it('rejects wrong key id', async () => { expect(await verifyIncoming(await signed('{}', { key: 'rq_other' }), '{}', cfg, store())).toMatchObject({ error: 'unknown key' }); });
});

describe('access request validation', () => {
  it('accepts a valid grant', () => expect(validateAccessRequest(req(), origin)).toBeNull());
  it('rejects wrong audience', () => expect(validateAccessRequest(req({ audience: 'https://evil.app' }), origin)).toBe('audience mismatch'));
  it('rejects expired', () => expect(validateAccessRequest(req({ expires_at: new Date(Date.now() - 1).toISOString() }), origin)).toBe('request expired'));
  it('rejects actor without MFA', () => expect(validateAccessRequest(req({ actor: { user_id: 'u', email: 'e', aal: 'aal1' } }), origin)).toBe('actor MFA required'));
  it('rejects unknown tenant', () => expect(validateAccessRequest(req({ tenant: 'acme' }), origin)).toBe('unknown tenant'));
  it('rejects manager for tenant all', () => expect(validateAccessRequest(req({ role: 'manager' }), origin)).toMatch(/not supported/));
  it('rejects viewer for a company', () => expect(validateAccessRequest(req({ role: 'viewer', tenant: '11111111-1111-1111-1111-111111111111' }), origin)).toMatch(/not supported/));
  it('rejects owner role', () => expect(validateAccessRequest(req({ role: 'owner' as any }), origin)).toBe('unsupported role'));
});

describe('introspection must match exactly', () => {
  const good = { active: true, request_id: 'r1', action: 'grant', target_email: 'A@x.com', role: 'admin', tenant: 'all', actor: { user_id: 'u1', email: 'curtis@x.com' } };
  it('matches', () => expect(introspectionMatches(good, req())).toBe(true));
  it('denies inactive (revoked)', () => expect(introspectionMatches({ ...good, active: false }, req())).toBe(false));
  it('denies different tenant', () => expect(introspectionMatches({ ...good, tenant: '11111111-1111-1111-1111-111111111111' }, req())).toBe(false));
  it('denies different role', () => expect(introspectionMatches({ ...good, role: 'viewer' }, req())).toBe(false));
  it('denies different actor', () => expect(introspectionMatches({ ...good, actor: { user_id: 'u2' } }, req())).toBe(false));
});

describe('hub calls fail closed', () => {
  const reply = (status: number, body: string, sig?: (nonce: string) => Promise<string>) => (async (_u: any, init: any) => {
    const nonce = init.headers['x-rq-nonce']; const h: Record<string, string> = {}; if (sig) h['x-rq-resp-sig'] = await sig(nonce);
    return new Response(body, { status, headers: h });
  }) as typeof fetch;
  const body = '{"active":true}';
  it('accepts a correctly signed reply', async () => expect(await callHub(cfg, '/x', {}, reply(200, body, (n) => respSig(cfg.secret, n, body)))).toEqual({ active: true }));
  it('denies missing reply signature', async () => expect(await callHub(cfg, '/x', {}, reply(200, body))).toBeNull());
  it('denies bad reply signature', async () => expect(await callHub(cfg, '/x', {}, reply(200, body, (n) => respSig('wrong', n, body)))).toBeNull());
  it('denies 401 after revocation', async () => expect(await callHub(cfg, '/x', {}, reply(401, body, (n) => respSig(cfg.secret, n, body)))).toBeNull());
  it('denies network error', async () => expect(await callHub(cfg, '/x', {}, (async () => { throw new Error('down'); }) as any)).toBeNull());
  it('denies key_id mismatch', async () => { const b = '{"active":true,"key_id":"rq_other"}'; expect(await callHub(cfg, '/x', {}, reply(200, b, (n) => respSig(cfg.secret, n, b)))).toBeNull(); });
});
