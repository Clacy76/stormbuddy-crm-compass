// Server-only supplier OAuth/token storage. Never import this module from client code.
import type { SupplierEnvironment, SupplierName } from "./supplier";
import { srsApiBaseName, srsAuthenticationSettings, srsAuthenticationUrl, srsClientCredentialsPayload } from "./srs";
import { ABC_CALLBACK_URL, ABC_OAUTH, ABC_USER_SCOPES, abcClientIdSecret, abcClientSecretSecret, requireAbcEnvironment } from "./abc";
import {
  assertQxoCodeVerifier,
  createQxoPkce,
  QXO_CALLBACK_URL,
  QXO_OAUTH,
  qxoAuthorizationUrl,
  qxoClientIdSecret,
  randomUrlSafeToken,
  requireQxoOAuthEnvironment,
} from "./qxo-oauth";

type TokenResponse = { access_token: string; refresh_token?: string; expires_in: number; refresh_token_expires_in?: number };
type ConnectionRow = { id: string; company_id: string; supplier: SupplierName; environment: SupplierEnvironment; status: string };
type ExchangeOptions = { environment?: SupplierEnvironment; codeVerifier?: string };

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not configured`);
  return value;
}
async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }
function prefix(supplier: SupplierName) { return supplier === "QXO" ? "QXO" : supplier === "ABC Supply" ? "ABC" : "SRS"; }

export function supplierOAuthMissing(supplier: SupplierName, environment?: SupplierEnvironment): string[] {
  const required = ["SUPPLIER_TOKEN_KEY"];
  if (supplier === "QXO") {
    required.push(qxoClientIdSecret(environment ?? "uat"), "QXO_API_SITE_ID");
  } else if (supplier === "ABC Supply") {
    const abcEnvironment = requireAbcEnvironment(environment ?? "sandbox");
    required.push(abcClientIdSecret(abcEnvironment), abcClientSecretSecret(abcEnvironment));
  } else {
    required.push(...srsAuthenticationSettings(environment ?? "sandbox").slice(1));
  }
  return required.filter((name) => !process.env[name]);
}

export function supplierSubmitMissing(supplier: SupplierName, environment?: SupplierEnvironment): string[] {
  const missing = supplierOAuthMissing(supplier, environment);
  // ABC's reviewed v2 order schema is implemented; SRS still fails closed pending its separate schema.
  if (supplier === "SRS Distribution") missing.push("SRS_CONFIRMED_ORDER_SCHEMA");
  return missing;
}

function tokenUrl(supplier: SupplierName, environment?: SupplierEnvironment): string {
  if (supplier === "QXO") return QXO_OAUTH[requireQxoOAuthEnvironment(environment)].tokenUrl;
  if (supplier === "ABC Supply") return ABC_OAUTH[requireAbcEnvironment(environment)].tokenUrl;
  return srsAuthenticationUrl(env(srsApiBaseName(environment ?? "sandbox")));
}

async function tokenRequest(supplier: SupplierName, params: Record<string, string>, environment?: SupplierEnvironment): Promise<TokenResponse> {
  const p = prefix(supplier);
  const qxo = supplier === "QXO";
  const abc = supplier === "ABC Supply";
  const srs = supplier === "SRS Distribution";
  const abcEnvironment = abc ? requireAbcEnvironment(environment) : null;
  const clientIdName = qxo ? qxoClientIdSecret(environment) : abcEnvironment ? abcClientIdSecret(abcEnvironment) : `${p}_CLIENT_ID`;
  const clientId = env(clientIdName);
  const headers: Record<string, string> = srs ? { "Content-Type": "application/json", Accept: "application/json" } : { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };
  const form = new URLSearchParams(params);
  if (qxo) {
    // QXO is a public client: identify it in the form body and never send a secret or Basic authorization.
    form.set("client_id", clientId);
    form.delete("client_secret");
  } else if (abcEnvironment) {
    headers["Authorization"] = `Basic ${btoa(`${clientId}:${env(abcClientSecretSecret(abcEnvironment))}`)}`;
    if (params["grant_type"] === "refresh_token") form.set("scope", ABC_USER_SCOPES);
  }
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const response = await fetch(tokenUrl(supplier, environment), {
      method: "POST",
      headers,
      body: srs ? JSON.stringify(srsClientCredentialsPayload(clientId, env("SRS_CLIENT_SECRET"))) : form.toString(),
      redirect: "manual",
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

export async function exchangeSupplierCode(supplier: SupplierName, code: string, redirectUri: string, options: ExchangeOptions = {}): Promise<TokenResponse> {
  if (supplier === "QXO") {
    const environment = requireQxoOAuthEnvironment(options.environment);
    const codeVerifier = assertQxoCodeVerifier(options.codeVerifier);
    if (redirectUri !== QXO_CALLBACK_URL) throw new Error("QXO redirect URI does not match the authorization attempt");
    return tokenRequest(supplier, { grant_type: "authorization_code", code, redirect_uri: redirectUri, code_verifier: codeVerifier }, environment);
  }
  if (supplier === "ABC Supply") {
    const environment = requireAbcEnvironment(options.environment);
    if (redirectUri !== ABC_CALLBACK_URL) throw new Error("ABC redirect URI does not match the authorization attempt");
    return tokenRequest(supplier, { grant_type: "authorization_code", code, redirect_uri: redirectUri }, environment);
  }
  throw new Error("SRS uses server-to-server client credentials, not browser authorization-code OAuth");
}

export async function authenticateSrsClientCredentials(environment: SupplierEnvironment): Promise<TokenResponse> {
  return tokenRequest("SRS Distribution", { grant_type: "client_credentials", scope: "ALL" }, environment);
}

export async function refreshSupplierToken(supplier: SupplierName, refreshToken: string, environment?: SupplierEnvironment): Promise<TokenResponse> {
  if (supplier === "SRS Distribution") return authenticateSrsClientCredentials(environment ?? "sandbox");
  if (supplier === "QXO") requireQxoOAuthEnvironment(environment);
  if (supplier === "ABC Supply") requireAbcEnvironment(environment);
  return tokenRequest(supplier, { grant_type: "refresh_token", refresh_token: refreshToken }, environment);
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

export async function readSupplierCodeVerifier(enc: string): Promise<string> {
  return assertQxoCodeVerifier(await decrypt(enc));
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
  if (supplier !== "SRS Distribution" && (!cred.refresh_token_enc || refreshExpired)) {
    await db.from("supplier_connections").update({ status: "error", submit_enabled: false, last_error: "Supplier sign-in expired; reconnect required", updated_at: new Date().toISOString() }).eq("id", conn.id);
    throw new Error("Supplier sign-in expired; reconnect required");
  }
  const oldRefresh = cred.refresh_token_enc ? await decrypt(cred.refresh_token_enc) : "";
  try {
    const tokens = await refreshSupplierToken(supplier, oldRefresh, conn.environment);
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
  if (supplier === "SRS Distribution") throw new Error("SRS uses server-to-server client credentials, not browser OAuth");
  const missing = supplierOAuthMissing(supplier, environment);
  if (missing.length) throw new Error(`Supplier OAuth is not configured: ${missing.join(", ")}`);
  const state = randomUrlSafeToken(48);
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state)))).map((b) => b.toString(16).padStart(2, "0")).join("");
  const qxo = supplier === "QXO";
  const abc = supplier === "ABC Supply";
  const abcEnvironment = abc ? requireAbcEnvironment(environment) : null;
  const pkce = qxo ? await createQxoPkce() : null;
  const origin = process.env["APP_ORIGIN"] ?? "https://newlook.stormbuddy.co";
  const redirectUri = qxo ? QXO_CALLBACK_URL : abc ? ABC_CALLBACK_URL : `${origin}/api/public/suppliers/callback`;
  const { error } = await (await admin()).from("supplier_oauth_states").insert({
    company_id: companyId, supplier, environment, state_hash: hash, created_by: userId,
    expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
    code_verifier_enc: pkce ? await encrypt(pkce.verifier) : null,
    redirect_uri: qxo || abc ? redirectUri : null,
  });
  if (error) throw new Error("Could not start supplier sign-in");
  if (qxo) {
    const qxoEnvironment = requireQxoOAuthEnvironment(environment);
    return qxoAuthorizationUrl({
      environment: qxoEnvironment,
      clientId: env(qxoClientIdSecret(qxoEnvironment)),
      redirectUri,
      state,
      challenge: pkce!.challenge,
    });
  }
  if (abcEnvironment) {
    const url = new URL(ABC_OAUTH[abcEnvironment].authorizeUrl);
    url.searchParams.set("client_id", env(abcClientIdSecret(abcEnvironment)));
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", state);
    url.searchParams.set("scope", ABC_USER_SCOPES);
    return url.toString();
  }
  throw new Error("Supplier does not support browser OAuth");
}
