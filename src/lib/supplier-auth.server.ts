// Server-only supplier OAuth/token storage. Never import this module from client code.
import type { SupplierEnvironment, SupplierName } from "./supplier";

type TokenResponse = { access_token: string; refresh_token?: string; expires_in: number; refresh_token_expires_in?: number };
type ConnectionRow = { id: string; company_id: string; supplier: SupplierName; environment: SupplierEnvironment; status: string };

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not configured`);
  return value;
}
async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }
function prefix(supplier: SupplierName) { return supplier === "QXO" ? "QXO" : supplier === "ABC Supply" ? "ABC" : "SRS"; }

export function supplierOAuthMissing(supplier: SupplierName): string[] {
  const p = prefix(supplier);
  return ["SUPPLIER_TOKEN_KEY", `${p}_CLIENT_ID`, `${p}_CLIENT_SECRET`, `${p}_OAUTH_AUTHORIZE_URL`, `${p}_OAUTH_TOKEN_URL`]
    .filter((name) => !process.env[name]);
}

export function supplierSubmitMissing(supplier: SupplierName): string[] {
  const missing = supplierOAuthMissing(supplier);
  if (supplier === "QXO" && !process.env["QXO_API_SITE_ID"]) missing.push("QXO_API_SITE_ID");
  if (supplier !== "QXO") missing.push(`${prefix(supplier)}_CONFIRMED_ORDER_SCHEMA`);
  return missing;
}

function tokenUrl(supplier: SupplierName): string {
  const configured = env(`${prefix(supplier)}_OAUTH_TOKEN_URL`);
  // The legacy Roofhub token location is an allowed default only when explicitly supplied by configuration.
  return configured;
}

async function tokenRequest(supplier: SupplierName, params: Record<string, string>): Promise<TokenResponse> {
  const p = prefix(supplier);
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const response = await fetch(tokenUrl(supplier), {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${env(`${p}_CLIENT_ID`)}:${env(`${p}_CLIENT_SECRET`)}`).toString("base64")}`,
        Accept: "application/json",
      },
      body: new URLSearchParams(params).toString(),
      signal: ctrl.signal,
    });
    // Never return or log the provider body: token-error responses can contain credentials.
    if (!response.ok) throw new Error(`Supplier token request failed (${response.status})`);
    const body = await response.json().catch(() => null) as Partial<TokenResponse> | null;
    if (!body?.access_token || typeof body.expires_in !== "number" || !Number.isFinite(body.expires_in) || body.expires_in <= 0) {
      throw new Error("Supplier token response was incomplete; connection was not accepted");
    }
    return body as TokenResponse;
  } finally { clearTimeout(timeout); }
}

export async function exchangeSupplierCode(supplier: SupplierName, code: string, redirectUri: string): Promise<TokenResponse> {
  return tokenRequest(supplier, { grant_type: "authorization_code", code, redirect_uri: redirectUri });
}

async function encrypt(token: string): Promise<string> {
  const { data, error } = await (await admin()).rpc("supplier_encrypt_token", { _token: token, _key: env("SUPPLIER_TOKEN_KEY") });
  if (error || !data) throw new Error("Could not encrypt supplier credentials");
  return data as string;
}
async function decrypt(enc: string): Promise<string> {
  const { data, error } = await (await admin()).rpc("supplier_decrypt_token", { _enc: enc, _key: env("SUPPLIER_TOKEN_KEY") });
  if (error || !data) throw new Error("Could not decrypt supplier credentials");
  return data as string;
}

async function connection(companyId: string, supplier: SupplierName): Promise<ConnectionRow> {
  const { data, error } = await (await admin()).from("supplier_connections")
    .select("id,company_id,supplier,environment,status").eq("company_id", companyId).eq("supplier", supplier).maybeSingle();
  if (error || !data) throw new Error("Supplier connection not found");
  if (data.status === "disconnected") throw new Error("Supplier is disconnected");
  return data as unknown as ConnectionRow;
}

export async function storeSupplierTokens(companyId: string, supplier: SupplierName, environment: SupplierEnvironment, tokens: TokenResponse, connectedBy: string, existingRefresh?: string, preserveVerification = false): Promise<void> {
  const db = await admin();
  const now = Date.now();
  const { data: conn, error: connError } = await db.from("supplier_connections").upsert({
    company_id: companyId, supplier, environment, status: "pending",
    ...(preserveVerification ? {} : { connected_by: connectedBy, submit_enabled: false, verified_at: null }),
    last_error: null, updated_at: new Date(now).toISOString(),
  }, { onConflict: "company_id,supplier" }).select("id").single();
  if (connError || !conn) throw new Error("Could not save supplier connection");
  const refresh = tokens.refresh_token ?? existingRefresh;
  const { error } = await db.from("supplier_credentials").upsert({
    connection_id: conn.id,
    access_token_enc: await encrypt(tokens.access_token),
    refresh_token_enc: refresh ? await encrypt(refresh) : null,
    access_expires_at: new Date(now + tokens.expires_in * 1000).toISOString(),
    refresh_expires_at: tokens.refresh_token_expires_in ? new Date(now + tokens.refresh_token_expires_in * 1000).toISOString() : null,
    updated_at: new Date(now).toISOString(),
  }, { onConflict: "connection_id" });
  if (error) throw new Error("Could not store encrypted supplier credentials");
}

/** Returns only a currently valid token. Refresh failure revokes usability rather than returning an expired token. */
export async function validSupplierToken(companyId: string, supplier: SupplierName): Promise<{ token: string; environment: SupplierEnvironment }> {
  const conn = await connection(companyId, supplier);
  const db = await admin();
  const { data: cred } = await db.from("supplier_credentials").select("access_token_enc,refresh_token_enc,access_expires_at,refresh_expires_at").eq("connection_id", conn.id).maybeSingle();
  if (!cred?.access_token_enc) throw new Error("Supplier sign-in is incomplete");
  const refreshExpired = cred.refresh_expires_at && Date.parse(cred.refresh_expires_at) <= Date.now();
  if (cred.access_expires_at && Date.parse(cred.access_expires_at) > Date.now() + 60_000) {
    return { token: await decrypt(cred.access_token_enc), environment: conn.environment };
  }
  if (!cred.refresh_token_enc || refreshExpired) {
    await db.from("supplier_connections").update({ status: "error", submit_enabled: false, last_error: "Supplier sign-in expired; reconnect required", updated_at: new Date().toISOString() }).eq("id", conn.id);
    throw new Error("Supplier sign-in expired; reconnect required");
  }
  const oldRefresh = await decrypt(cred.refresh_token_enc);
  try {
    const tokens = await tokenRequest(supplier, { grant_type: "refresh_token", refresh_token: oldRefresh });
    await storeSupplierTokens(companyId, supplier, conn.environment, tokens, conn.company_id, oldRefresh, true);
    // Refresh must not erase a verified account/branch selection.
    await db.from("supplier_connections").update({ status: "connected", last_error: null, updated_at: new Date().toISOString() }).eq("id", conn.id);
    return { token: tokens.access_token, environment: conn.environment };
  } catch {
    await db.from("supplier_connections").update({ status: "error", submit_enabled: false, last_error: "Supplier token refresh failed; reconnect required", updated_at: new Date().toISOString() }).eq("id", conn.id);
    throw new Error("Supplier token refresh failed; reconnect required");
  }
}

export async function startSupplierOAuth(companyId: string, supplier: SupplierName, environment: SupplierEnvironment, userId: string): Promise<string> {
  const missing = supplierOAuthMissing(supplier);
  if (missing.length) throw new Error(`Supplier OAuth is not configured: ${missing.join(", ")}`);
  const state = crypto.randomUUID() + crypto.randomUUID();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state)))).map((b) => b.toString(16).padStart(2, "0")).join("");
  const { error } = await (await admin()).from("supplier_oauth_states").insert({ company_id: companyId, supplier, environment, state_hash: hash, created_by: userId, expires_at: new Date(Date.now() + 15 * 60_000).toISOString() });
  if (error) throw new Error("Could not start supplier sign-in");
  const p = prefix(supplier);
  const origin = process.env["APP_ORIGIN"] ?? "https://newlook.stormbuddy.co";
  const url = new URL(env(`${p}_OAUTH_AUTHORIZE_URL`));
  url.searchParams.set("client_id", env(`${p}_CLIENT_ID`));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", `${origin}/api/public/suppliers/callback`);
  url.searchParams.set("state", state);
  const scopes = process.env[`${p}_OAUTH_SCOPES`];
  if (scopes) url.searchParams.set("scope", scopes);
  return url.toString();
}
