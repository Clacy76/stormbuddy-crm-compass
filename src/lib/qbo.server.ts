// Server-only QuickBooks Online client. Never import from client-reachable modules —
// load with `await import("@/lib/qbo.server")` inside handlers after authorization.
// Tokens live pgcrypto-encrypted in qbo_connections; they are decrypted only here,
// never logged, never returned to the browser.
import { QBO_URLS, retryDelaySeconds, type QboEnvironment } from "./qbo";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`qbo_not_configured:${name}`);
  return v;
}

function tokenKey(): string {
  return env("QBO_TOKEN_KEY");
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

interface ConnectionRow {
  id: string;
  company_id: string;
  realm_id: string;
  environment: QboEnvironment;
  access_token_enc: string | null;
  refresh_token_enc: string | null;
  access_expires_at: string | null;
  status: string;
}

async function getConnection(companyId: string): Promise<ConnectionRow> {
  const sb = await admin();
  const { data, error } = await sb
    .from("qbo_connections")
    .select("id, company_id, realm_id, environment, access_token_enc, refresh_token_enc, access_expires_at, status")
    .eq("company_id", companyId)
    .maybeSingle();
  if (error) throw new Error(`qbo_connection_read_failed:${error.message}`);
  if (!data) throw new Error("qbo_not_connected");
  if (data.status !== "connected") throw new Error(`qbo_status:${data.status}`);
  return data as unknown as ConnectionRow;
}

async function decrypt(enc: string): Promise<string> {
  const sb = await admin();
  const { data, error } = await sb.rpc("qbo_decrypt_token", { _enc: enc, _key: tokenKey() });
  if (error || !data) throw new Error(`qbo_decrypt_failed:${error?.message ?? "empty"}`);
  return data as string;
}

async function encrypt(token: string): Promise<string> {
  const sb = await admin();
  const { data, error } = await sb.rpc("qbo_encrypt_token", { _token: token, _key: tokenKey() });
  if (error || !data) throw new Error(`qbo_encrypt_failed:${error?.message ?? "empty"}`);
  return data as string;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number; // seconds, ~3600
  x_refresh_token_expires_in: number; // seconds, ~100 days
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const clientId = env("QBO_CLIENT_ID");
  const clientSecret = env("QBO_CLIENT_SECRET");
  const res = await fetch(QBO_URLS.sandbox.token, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      Accept: "application/json",
    },
    body: new URLSearchParams(params).toString(),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`qbo_token_failed:${res.status}:${body.slice(0, 200)}`);
  return JSON.parse(body) as TokenResponse;
}

/** Exchange the OAuth authorization code for tokens (used by the callback route). */
export async function exchangeCode(code: string, redirectUri: string): Promise<TokenResponse> {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
}

/** Persist tokens encrypted; rotates the refresh token on every refresh. */
export async function storeTokens(companyId: string, realmId: string, t: TokenResponse, connectedBy?: string): Promise<void> {
  const sb = await admin();
  const now = Date.now();
  const row = {
    company_id: companyId,
    realm_id: realmId,
    environment: (process.env["QBO_ENVIRONMENT"] === "production" ? "production" : "sandbox") as QboEnvironment,
    access_token_enc: await encrypt(t.access_token),
    refresh_token_enc: await encrypt(t.refresh_token),
    access_expires_at: new Date(now + t.expires_in * 1000).toISOString(),
    refresh_expires_at: new Date(now + t.x_refresh_token_expires_in * 1000).toISOString(),
    status: "connected",
    last_error: null,
    ...(connectedBy ? { connected_by: connectedBy } : {}),
    updated_at: new Date(now).toISOString(),
  };
  const { error } = await sb.from("qbo_connections").upsert(row, { onConflict: "company_id" });
  if (error) throw new Error(`qbo_connection_write_failed:${error.message}`);
}

/** Returns a valid access token, refreshing (and rotating the refresh token) when near expiry. */
export async function validAccessToken(companyId: string): Promise<{ token: string; realmId: string; environment: QboEnvironment }> {
  const conn = await getConnection(companyId);
  const expiresSoon = !conn.access_expires_at || Date.parse(conn.access_expires_at) < Date.now() + 60_000;
  if (!expiresSoon && conn.access_token_enc) {
    return { token: await decrypt(conn.access_token_enc), realmId: conn.realm_id, environment: conn.environment };
  }
  if (!conn.refresh_token_enc) throw new Error("qbo_not_connected");
  const refreshToken = await decrypt(conn.refresh_token_enc);
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });
  await storeTokens(companyId, conn.realm_id, t);
  return { token: t.access_token, realmId: conn.realm_id, environment: conn.environment };
}

async function qboFetch(companyId: string, path: string, init?: RequestInit): Promise<unknown> {
  const { token, realmId, environment } = await validAccessToken(companyId);
  const res = await fetch(`${QBO_URLS[environment].api}/v3/company/${realmId}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`qbo_api_failed:${res.status}:${body.slice(0, 300)}`);
  return body ? JSON.parse(body) : {};
}

export async function qboQuery(companyId: string, query: string): Promise<Array<Record<string, unknown>>> {
  const out = (await qboFetch(companyId, `/query?query=${encodeURIComponent(query)}`)) as {
    QueryResponse?: Record<string, Array<Record<string, unknown>>>;
  };
  const qr = out.QueryResponse ?? {};
  const first = Object.values(qr)[0];
  return Array.isArray(first) ? first : [];
}

/** Canonical read of one entity — webhooks queue this; payload contents are never trusted. */
export async function qboGetEntity(companyId: string, entity: string, id: string): Promise<Record<string, unknown>> {
  const out = (await qboFetch(companyId, `/${entity}/${id}`)) as Record<string, Record<string, unknown>>;
  return Object.values(out)[0] ?? {};
}

/**
 * Create an invoice in QBO. Idempotent: the durable queue's unique dedupe_key means a
 * retried row is skipped before we ever call QBO, and the QBO RequestId header gives
 * Intuit-side idempotency for retried identical creates.
 */
export async function qboCreateInvoice(companyId: string, payload: Record<string, unknown>, requestId: string): Promise<Record<string, unknown>> {
  const out = (await qboFetch(companyId, `/invoice?requestid=${encodeURIComponent(requestId)}`, {
    method: "POST",
    body: JSON.stringify(payload),
  })) as { Invoice?: Record<string, unknown> };
  return out.Invoice ?? {};
}

/** Marks a queue row done/failed with backoff; keeps the audit trail. */
export async function settleQueueRow(
  queueId: string,
  companyId: string,
  result: { ok: true; qboId?: string } | { ok: false; error: string },
): Promise<void> {
  const sb = await admin();
  if (result.ok) {
    await sb
      .from("qbo_sync_queue")
      .update({ status: "done", qbo_id: result.qboId ?? null, last_error: null, updated_at: new Date().toISOString() })
      .eq("id", queueId);
    return;
  }
  const { data } = await sb.from("qbo_sync_queue").select("attempts").eq("id", queueId).single();
  const attempts = ((data?.attempts as number | undefined) ?? 0) + 1;
  const dead = attempts >= 8;
  await sb
    .from("qbo_sync_queue")
    .update({
      status: dead ? "failed" : "queued",
      attempts,
      next_retry_at: new Date(Date.now() + retryDelaySeconds(attempts) * 1000).toISOString(),
      last_error: result.error.slice(0, 500),
      updated_at: new Date().toISOString(),
    })
    .eq("id", queueId);
}

export async function logEvent(companyId: string, action: string, detail: string, actor?: string): Promise<void> {
  const sb = await admin();
  await sb.from("qbo_sync_events").insert({ company_id: companyId, action, detail: detail.slice(0, 1000), actor: actor ?? null });
}
