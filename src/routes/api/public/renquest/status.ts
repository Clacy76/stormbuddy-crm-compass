import { createFileRoute } from '@tanstack/react-router';
import { signedReply, verifyIncoming, SUPPORTED_ROLES } from '@/lib/renquest';
import { NOT_CONFIGURED, rqAdmin, rqConfig, storeNonce } from '@/lib/renquest.server';

// Signed aggregate status/metrics for the hub. Counts only; no user identities.
export const Route = createFileRoute('/api/public/renquest/status')({
  server: { handlers: { POST: async ({ request }) => {
    const cfg = rqConfig();
    if (!cfg) return Response.json(NOT_CONFIGURED, { status: 503 });
    const raw = await request.text();
    const v = await verifyIncoming(request.headers, raw, cfg, (n) => storeNonce(n, 'in'));
    if (!v.ok) return signedReply(cfg, v.nonce, { ok: false, error: v.error }, 401);
    const db = await rqAdmin();
    const count = async (t: string, f?: (q: any) => any) => { let q: any = db.from(t as any).select('*', { count: 'exact', head: true }); if (f) q = f(q); const { count: c } = await q; return c ?? 0; };
    const [companies, members, admins, partners, conn] = await Promise.all([
      count('companies'), count('company_members'),
      count('platform_roles', (q) => q.eq('role', 'super_admin')), count('platform_roles', (q) => q.eq('role', 'partner')),
      db.from('renquest_connection').select('handshake_ok_at,last_grant_at').eq('key_id', cfg.keyId).maybeSingle(),
    ]);
    return signedReply(cfg, v.nonce, { ok: true, app: 'stormbuddy-crm', key_id: cfg.keyId, metrics: { companies, members, super_admins: admins, partners },
      connection: conn.data ?? null, capabilities: { access: { ok: true }, sso: { ok: false } }, roles_supported: SUPPORTED_ROLES });
  } } },
});
