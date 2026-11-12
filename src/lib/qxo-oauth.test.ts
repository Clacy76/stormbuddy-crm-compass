import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createQxoPkce,
  QXO_CALLBACK_URL,
  QXO_OAUTH,
  qxoAuthorizationUrl,
  qxoS256Challenge,
} from "./qxo-oauth";
import { exchangeSupplierCode, refreshSupplierToken, startSupplierOAuth, supplierOAuthMissing } from "./supplier-auth.server";
import { QXO_BASE } from "./qxo-rules";

const db = vi.hoisted(() => ({ insert: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: () => ({ insert: db.insert }), rpc: db.rpc },
}));

const KEYS = [
  "SUPPLIER_TOKEN_KEY", "QXO_API_SITE_ID", "QXO_CLIENT_ID_UAT", "QXO_CLIENT_ID_PRODUCTION", "QXO_CLIENT_SECRET",
  "ABC_CLIENT_ID", "ABC_CLIENT_SECRET", "ABC_OAUTHORIZE_URL", "ABC_OAUTH_AUTHORIZE_URL", "ABC_OAUTH_TOKEN_URL",
  "ABC_CLIENT_ID_SANDBOX", "ABC_CLIENT_SECRET_SANDBOX", "ABC_CLIENT_ID_PRODUCTION", "ABC_CLIENT_SECRET_PRODUCTION",
] as const;
const saved = new Map<string, string | undefined>();
const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";

beforeEach(() => {
  db.insert.mockReset();
  db.rpc.mockReset();
  db.rpc.mockImplementation((_name, args) => Promise.resolve({ data: `encrypted:${args._token}`, error: null }));
  db.insert.mockResolvedValue({ error: null });
  for (const key of KEYS) { saved.set(key, process.env[key]); delete process.env[key]; }
});
afterEach(() => {
  for (const key of KEYS) {
    const value = saved.get(key);
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  saved.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function tokenResponse() {
  return new Response(JSON.stringify({ access_token: "token", refresh_token: "next-refresh", expires_in: 300 }), { status: 200, headers: { "Content-Type": "application/json" } });
}

describe("QXO public-client PKCE", () => {
  it("uses the RFC 7636 S256 derivation and fresh high-entropy verifiers", async () => {
    await expect(qxoS256Challenge(verifier)).resolves.toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    const first = await createQxoPkce();
    const second = await createQxoPkce();
    expect(first.verifier).toHaveLength(86);
    expect(first.verifier).not.toBe(second.verifier);
    expect(first.challenge).toBe(await qxoS256Challenge(first.verifier));
  });

  it("builds the discovered UAT authorization URL with exact scope, callback and S256", async () => {
    const url = new URL(qxoAuthorizationUrl({ environment: "uat", clientId: "existing-uat-client", redirectUri: QXO_CALLBACK_URL, state: "one-time-state", challenge: await qxoS256Challenge(verifier) }));
    expect(url.origin + url.pathname).toBe(QXO_OAUTH.uat.authorizeUrl);
    expect(url.searchParams.get("client_id")).toBe("existing-uat-client");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("redirect_uri")).toBe(QXO_CALLBACK_URL);
    expect(url.searchParams.get("scope")).toBe("openid offline_access");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.has("client_secret")).toBe(false);
    expect(url.hash).toBe("");
  });

  it("requires only the existing environment client, apiSiteId and token encryption key", () => {
    expect(supplierOAuthMissing("QXO", "uat")).toEqual(["SUPPLIER_TOKEN_KEY", "QXO_CLIENT_ID_UAT", "QXO_API_SITE_ID"]);
    process.env["SUPPLIER_TOKEN_KEY"] = "encryption-key";
    process.env["QXO_API_SITE_ID"] = "existing-site";
    process.env["QXO_CLIENT_ID_UAT"] = "existing-uat-client";
    process.env["QXO_CLIENT_ID_PRODUCTION"] = "existing-production-client";
    process.env["QXO_CLIENT_SECRET"] = "must-not-be-required";
    expect(supplierOAuthMissing("QXO", "uat")).toEqual([]);
    expect(supplierOAuthMissing("QXO", "production")).toEqual([]);
  });

  it("exchanges a UAT code with its bound client, verifier and exact redirect, never a secret", async () => {
    process.env["QXO_CLIENT_ID_UAT"] = "existing-uat-client";
    process.env["QXO_CLIENT_ID_PRODUCTION"] = "existing-production-client";
    process.env["QXO_CLIENT_SECRET"] = "must-not-be-sent";
    const fetchMock = vi.fn().mockResolvedValue(tokenResponse());
    vi.stubGlobal("fetch", fetchMock);
    await exchangeSupplierCode("QXO", "auth-code", QXO_CALLBACK_URL, { environment: "uat", codeVerifier: verifier });
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    const body = new URLSearchParams(String(init.body));
    expect(url).toBe(QXO_OAUTH.uat.tokenUrl);
    expect(init.headers).not.toHaveProperty("Authorization");
    expect(body.get("client_id")).toBe("existing-uat-client");
    expect(body.get("code_verifier")).toBe(verifier);
    expect(body.get("redirect_uri")).toBe(QXO_CALLBACK_URL);
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.has("client_secret")).toBe(false);
  });

  it("refreshes only against the connection's bound production realm and client", async () => {
    process.env["QXO_CLIENT_ID_UAT"] = "existing-uat-client";
    process.env["QXO_CLIENT_ID_PRODUCTION"] = "existing-production-client";
    process.env["QXO_CLIENT_SECRET"] = "must-not-be-sent";
    const fetchMock = vi.fn().mockResolvedValue(tokenResponse());
    vi.stubGlobal("fetch", fetchMock);
    await refreshSupplierToken("QXO", "old-refresh", "production");
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    const body = new URLSearchParams(String(init.body));
    expect(url).toBe(QXO_OAUTH.production.tokenUrl);
    expect(body.get("client_id")).toBe("existing-production-client");
    expect(body.get("refresh_token")).toBe("old-refresh");
    expect(body.get("grant_type")).toBe("refresh_token");
    expect(body.has("code_verifier")).toBe(false);
    expect(body.has("client_secret")).toBe(false);
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("fails closed before fetch without explicit environment, verifier or exact callback", async () => {
    process.env["QXO_CLIENT_ID_UAT"] = "existing-uat-client";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(exchangeSupplierCode("QXO", "code", QXO_CALLBACK_URL, { codeVerifier: verifier })).rejects.toThrow("explicit UAT or production");
    await expect(exchangeSupplierCode("QXO", "code", QXO_CALLBACK_URL, { environment: "uat" })).rejects.toThrow("PKCE verifier");
    await expect(exchangeSupplierCode("QXO", "code", "https://newlook.stormbuddy.co/api/public/suppliers/callback#other", { environment: "uat", codeVerifier: verifier })).rejects.toThrow("redirect URI");
    await expect(refreshSupplierToken("QXO", "refresh")).rejects.toThrow("explicit UAT or production");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stores each QXO verifier encrypted with its one-time company, user and environment state", async () => {
    process.env["SUPPLIER_TOKEN_KEY"] = "encryption-key";
    process.env["QXO_API_SITE_ID"] = "existing-site";
    process.env["QXO_CLIENT_ID_UAT"] = "existing-uat-client";
    const companyId = "11111111-1111-4111-8111-111111111111";
    const userId = "22222222-2222-4222-8222-222222222222";
    const before = Date.now();
    const first = new URL(await startSupplierOAuth(companyId, "QXO", "uat", userId));
    const second = new URL(await startSupplierOAuth(companyId, "QXO", "uat", userId));
    expect(db.insert).toHaveBeenCalledTimes(2);
    const firstRow = db.insert.mock.calls[0]![0] as Record<string, string>;
    const secondRow = db.insert.mock.calls[1]![0] as Record<string, string>;
    expect(firstRow).toMatchObject({ company_id: companyId, created_by: userId, supplier: "QXO", environment: "uat", redirect_uri: QXO_CALLBACK_URL });
    expect(firstRow).not.toHaveProperty("used_at");
    expect(firstRow["code_verifier_enc"]).toMatch(/^encrypted:/);
    expect(firstRow["state_hash"]).not.toBe(secondRow["state_hash"]);
    expect(firstRow["code_verifier_enc"]).not.toBe(secondRow["code_verifier_enc"]);
    const storedVerifier = firstRow["code_verifier_enc"]!.slice("encrypted:".length);
    expect(first.searchParams.get("code_challenge")).toBe(await qxoS256Challenge(storedVerifier));
    expect(first.searchParams.get("state")).not.toBe(second.searchParams.get("state"));
    const expectedHash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(first.searchParams.get("state")!)))).map((b) => b.toString(16).padStart(2, "0")).join("");
    expect(firstRow["state_hash"]).toBe(expectedHash);
    const lifetime = Date.parse(firstRow["expires_at"]!) - before;
    expect(lifetime).toBeGreaterThan(14 * 60_000);
    expect(lifetime).toBeLessThanOrEqual(15 * 60_000 + 1_000);
  });

  it("keeps QXO API hosts environment-specific", () => {
    expect(QXO_BASE.uat).toBe("https://uat-api.qxo.com");
    expect(QXO_BASE.production).toBe("https://api.qxo.com");
  });

  it("preserves ABC's separate confidential-client token request on its documented sandbox realm", async () => {
    process.env["ABC_CLIENT_ID_SANDBOX"] = "abc-id";
    process.env["ABC_CLIENT_SECRET_SANDBOX"] = "abc-secret";
    process.env["ABC_CLIENT_ID_PRODUCTION"] = "must-not-be-used";
    process.env["ABC_CLIENT_SECRET_PRODUCTION"] = "must-not-be-used";
    const fetchMock = vi.fn().mockResolvedValue(tokenResponse());
    vi.stubGlobal("fetch", fetchMock);
    await exchangeSupplierCode("ABC Supply", "code", "https://newlook.stormbuddy.co/api/public/suppliers/callback", { environment: "sandbox" });
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    const body = new URLSearchParams(String(init.body));
    expect(url).toContain("sandbox.auth.partners.abcsupply.com");
    expect(headers["Authorization"]).toBe(`Basic ${Buffer.from("abc-id:abc-secret").toString("base64")}`);
    expect(body.has("code_verifier")).toBe(false);
    expect(body.has("client_id")).toBe(false);
  });
});
