// Renquest Command Center connector protocol: pure, runtime-agnostic (Web Crypto).
export const RQ_ISSUER = 'renquest-command-center';
export const RQ_MAX_SKEW_MS = 5 * 60 * 1000;
export const RQ_APP_ORIGINS = ['https://newlook.stormbuddy.co', 'https://stormbuddy-crm-compass.lovable.app'];
export const SUPPORTED_ROLES = {
  all: { admin: 'platform super_admin (never owner)', viewer: 'platform partner (read-only)', manager: null },
  company: { admin: 'company admin', manager: 'company sales_manager', viewer: null },
} as const;

const enc = new TextEncoder();
export async function hmacHex(secret: string, msg: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
  return Array.from(s, (b) => b.toString(16).padStart(2, '0')).join('');
}
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
export function newNonce() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}
export const reqSig = (secret: string, ts: string, nonce: string, body: string) => hmacHex(secret, `${ts}.${nonce}.${body}`);
export const respSig = (secret: string, nonce: string, body: string) => hmacHex(secret, `resp.${nonce}.${body}`);

export type RqConfig = { keyId: string; secret: string; hub: string };
export type NonceStore = (nonce: string) => Promise<boolean>; // true = fresh (stored), false = replay

export async function verifyIncoming(h: Headers, body: string, cfg: RqConfig, useNonce: NonceStore, now = Date.now()):
  Promise<{ ok: true; nonce: string } | { ok: false; error: string; nonce?: string }> {
  const key = h.get('x-rq-key'), ts = h.get('x-rq-ts'), nonce = h.get('x-rq-nonce'), sig = h.get('x-rq-sig');
  if (!key || !ts || !nonce || !sig) return { ok: false, error: 'missing signature headers' };
  if (!/^[0-9a-f]{32}$/.test(nonce)) return { ok: false, error: 'bad nonce' };
  if (!safeEqual(key, cfg.keyId)) return { ok: false, error: 'unknown key', nonce };
  const t = Number(ts);
  if (!Number.isFinite(t) || Math.abs(now - t) > RQ_MAX_SKEW_MS) return { ok: false, error: 'expired timestamp', nonce };
  if (!safeEqual(await reqSig(cfg.secret, ts, nonce, body), sig.toLowerCase())) return { ok: false, error: 'bad signature', nonce };
  if (!(await useNonce(nonce))) return { ok: false, error: 'replayed nonce', nonce };
  return { ok: true, nonce };
}

export async function signedReply(cfg: RqConfig, nonce: string | undefined, payload: unknown, status = 200) {
  const body = JSON.stringify(payload);
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (nonce) headers['x-rq-resp-sig'] = await respSig(cfg.secret, nonce, body);
  return new Response(body, { status, headers });
}

/** Signed call to the hub; fails closed (returns null) on any problem. */
export async function callHub(cfg: RqConfig, path: string, payload: unknown, fetchImpl: typeof fetch = fetch, timeoutMs = 10000): Promise<any | null> {
  const body = JSON.stringify(payload), ts = String(Date.now()), nonce = newNonce();
  try {
    const res = await fetchImpl(`${cfg.hub.replace(/\/$/, '')}${path}`, {
      method: 'POST', body, signal: AbortSignal.timeout(timeoutMs),
      headers: { 'content-type': 'application/json', 'x-rq-key': cfg.keyId, 'x-rq-ts': ts, 'x-rq-nonce': nonce, 'x-rq-sig': await reqSig(cfg.secret, ts, nonce, body) },
    });
    const text = await res.text();
    if (res.status !== 200) return null;
    const rs = res.headers.get('x-rq-resp-sig');
    if (!rs || !safeEqual(await respSig(cfg.secret, nonce, text), rs.toLowerCase())) return null;
    const j = JSON.parse(text);
    if (j && j.key_id !== undefined && j.key_id !== cfg.keyId) return null;
    return j;
  } catch { return null; }
}

export type AccessRequest = {
  request_id: string; idempotency_key: string; action: 'grant' | 'change' | 'revoke'; email: string;
  role: 'admin' | 'manager' | 'viewer'; tenant: string; actor: { user_id: string; email: string; aal: string };
  issued_at: string; expires_at: string; audience: string; issuer: string;
};

export function validateAccessRequest(r: any, origin: string, now = Date.now()): string | null {
  if (!r || typeof r !== 'object') return 'bad body';
  for (const k of ['request_id', 'idempotency_key', 'email', 'tenant', 'audience', 'issuer', 'expires_at']) if (typeof r[k] !== 'string' || !r[k]) return `missing ${k}`;
  if (r.issuer !== RQ_ISSUER) return 'bad issuer';
  if (r.audience !== origin || !RQ_APP_ORIGINS.includes(origin)) return 'audience mismatch';
  const exp = Date.parse(r.expires_at); if (!Number.isFinite(exp) || exp <= now) return 'request expired';
  if (!['grant', 'change', 'revoke'].includes(r.action)) return 'unsupported action';
  if (!['admin', 'manager', 'viewer'].includes(r.role)) return 'unsupported role';
  if (!r.actor || r.actor.aal !== 'aal2') return 'actor MFA required';
  const t = r.tenant === 'all' ? SUPPORTED_ROLES.all : /^[0-9a-f-]{36}$/i.test(r.tenant) ? SUPPORTED_ROLES.company : null;
  if (!t) return 'unknown tenant';
  if (r.action !== 'revoke' && !t[r.role as 'admin']) return `role ${r.role} not supported for this tenant`;
  return null;
}

export function introspectionMatches(reply: any, r: AccessRequest) {
  if (!reply || reply.active !== true) return false;
  const a = reply.actor;
  const actorOk = typeof a === 'string' ? (a === r.actor.user_id || a.toLowerCase() === r.actor.email.toLowerCase())
    : !!a && a.user_id === r.actor.user_id && (!a.email || String(a.email).toLowerCase() === r.actor.email.toLowerCase());
  return actorOk && reply.request_id === r.request_id && reply.action === r.action
    && String(reply.target_email ?? '').toLowerCase() === r.email.toLowerCase() && reply.role === r.role && reply.tenant === r.tenant;
}
