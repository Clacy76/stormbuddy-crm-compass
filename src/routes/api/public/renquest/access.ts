import { createFileRoute } from '@tanstack/react-router';
import { callHub, introspectionMatches, signedReply, validateAccessRequest, verifyIncoming, type AccessRequest } from '@/lib/renquest';
import { NOT_CONFIGURED, rqAdmin, rqConfig, storeNonce } from '@/lib/renquest.server';

export const Route = createFileRoute('/api/public/renquest/access')({
  server: { handlers: { POST: async ({ request }) => {
    const cfg = rqConfig();
    if (!cfg) return Response.json(NOT_CONFIGURED, { status: 503 });
    const raw = await request.text();
    const v = await verifyIncoming(request.headers, raw, cfg, (n) => storeNonce(n, 'in'));
    if (!v.ok) return signedReply(cfg, v.nonce, { ok: false, error: v.error }, 401);
    const deny = (error: string, status = 403) => signedReply(cfg, v.nonce, { ok: false, error }, status);
    let r: AccessRequest; try { r = JSON.parse(raw); } catch { return deny('bad body', 400); }
    const bad = validateAccessRequest(r, new URL(request.url).origin);
    if (bad) return deny(bad, 400);
    const db = await rqAdmin();
    const { data: conn } = await db.from('renquest_connection').select('handshake_ok_at').eq('key_id', cfg.keyId).maybeSingle();
    if (!conn?.handshake_ok_at) return deny('handshake not completed');
    const intro = await callHub(cfg, '/api/public/cc/introspect', { type: 'access', request_id: r.request_id });
    if (!introspectionMatches(intro, r)) return deny('hub introspection denied');
    const { data, error } = await db.rpc('renquest_apply_access', { _request_id: r.request_id, _idem: r.idempotency_key, _key_id: cfg.keyId, _action: r.action, _email: r.email, _role: r.role, _tenant: r.tenant, _actor: r.actor as any });
    if (error) return deny(error.message.slice(0, 200), 422);
    return signedReply(cfg, v.nonce, { ok: true, request_id: r.request_id, replayed: !!(data as any)?.replayed });
  } } },
});
