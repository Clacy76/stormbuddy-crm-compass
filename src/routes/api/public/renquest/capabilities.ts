import { createFileRoute } from '@tanstack/react-router';
import { callHub, signedReply, verifyIncoming } from '@/lib/renquest';
import { NOT_CONFIGURED, rqAdmin, rqConfig, storeNonce } from '@/lib/renquest.server';

export const Route = createFileRoute('/api/public/renquest/capabilities')({
  server: { handlers: { POST: async ({ request }) => {
    const cfg = rqConfig();
    if (!cfg) return Response.json(NOT_CONFIGURED, { status: 503 });
    const raw = await request.text();
    const v = await verifyIncoming(request.headers, raw, cfg, (n) => storeNonce(n, 'in'));
    if (!v.ok) return signedReply(cfg, v.nonce, { ok: false, error: v.error }, 401);
    let body: any; try { body = JSON.parse(raw); } catch { return signedReply(cfg, v.nonce, { ok: false, error: 'bad body' }, 400); }
    if (!/^[0-9a-f]{32}$/.test(body?.challenge ?? '') || body.key_id !== cfg.keyId) return signedReply(cfg, v.nonce, { ok: false, error: 'bad challenge' }, 400);
    const db = await rqAdmin();
    const self = await callHub(cfg, '/api/public/cc/introspect', { type: 'selfcheck', challenge: body.challenge });
    if (!self || self.active !== true) {
      await db.from('renquest_connection').upsert({ key_id: cfg.keyId, handshake_ok_at: null, last_error: 'selfcheck failed', updated_at: new Date().toISOString() });
      return signedReply(cfg, v.nonce, { ok: false, error: 'revocation selfcheck failed' }, 502);
    }
    const capabilities = { access: { ok: true }, sso: { ok: false } };
    await db.from('renquest_connection').upsert({ key_id: cfg.keyId, handshake_ok_at: new Date().toISOString(), last_challenge: body.challenge, capabilities, last_error: null, updated_at: new Date().toISOString() });
    return signedReply(cfg, v.nonce, { challenge: body.challenge, key_id: cfg.keyId, capabilities });
  } } },
});
