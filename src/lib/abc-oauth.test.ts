import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ABC_CALLBACK_URL, ABC_OAUTH, ABC_USER_SCOPES } from "./abc";
import { exchangeSupplierCode, refreshSupplierToken, startSupplierOAuth, supplierOAuthMissing, supplierSubmitMissing } from "./supplier-auth.server";

const db = vi.hoisted(() => ({ insert: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ insert: db.insert }), rpc: db.rpc } }));
const KEYS = ["SUPPLIER_TOKEN_KEY", "ABC_CLIENT_ID_SANDBOX", "ABC_CLIENT_SECRET_SANDBOX", "ABC_CLIENT_ID_PRODUCTION", "ABC_CLIENT_SECRET_PRODUCTION"] as const;
const saved = new Map<string, string | undefined>();

beforeEach(() => {
  db.insert.mockReset(); db.rpc.mockReset(); db.insert.mockResolvedValue({ error: null });
  db.rpc.mockImplementation((_name, args) => Promise.resolve({ data: `encrypted:${args._token}`, error: null }));
  for (const key of KEYS) { saved.set(key, process.env[key]); delete process.env[key]; }
});
afterEach(() => {
  for (const key of KEYS) { const value = saved.get(key); if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  saved.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks();
});

function tokenResponse() { return new Response(JSON.stringify({ access_token: "token", refresh_token: "refresh", expires_in: 1800 }), { status: 200, headers: { "Content-Type": "application/json" } }); }

describe("ABC confidential-client environment isolation", () => {
  it("requires only the new environment-matching application credentials and token encryption key", () => {
    expect(supplierOAuthMissing("ABC Supply", "sandbox")).toEqual(["SUPPLIER_TOKEN_KEY", "ABC_CLIENT_ID_SANDBOX", "ABC_CLIENT_SECRET_SANDBOX"]);
    expect(supplierSubmitMissing("ABC Supply", "sandbox")).toEqual(["SUPPLIER_TOKEN_KEY", "ABC_CLIENT_ID_SANDBOX", "ABC_CLIENT_SECRET_SANDBOX"]);
    process.env["SUPPLIER_TOKEN_KEY"] = "key";
    process.env["ABC_CLIENT_ID_SANDBOX"] = "new-sandbox-id";
    process.env["ABC_CLIENT_SECRET_SANDBOX"] = "new-sandbox-secret";
    expect(supplierOAuthMissing("ABC Supply", "sandbox")).toEqual([]);
    expect(supplierOAuthMissing("ABC Supply", "production")).toEqual(["ABC_CLIENT_ID_PRODUCTION", "ABC_CLIENT_SECRET_PRODUCTION"]);
  });

  it("binds the one-time state to company, user, sandbox and exact callback without applying QXO PKCE", async () => {
    process.env["SUPPLIER_TOKEN_KEY"] = "key";
    process.env["ABC_CLIENT_ID_SANDBOX"] = "new-sandbox-id";
    process.env["ABC_CLIENT_SECRET_SANDBOX"] = "new-sandbox-secret";
    const url = new URL(await startSupplierOAuth("11111111-1111-4111-8111-111111111111", "ABC Supply", "sandbox", "22222222-2222-4222-8222-222222222222"));
    const row = db.insert.mock.calls[0]![0] as Record<string, unknown>;
    expect(url.origin + url.pathname).toBe(ABC_OAUTH.sandbox.authorizeUrl);
    expect(url.searchParams.get("client_id")).toBe("new-sandbox-id");
    expect(url.searchParams.get("redirect_uri")).toBe(ABC_CALLBACK_URL);
    expect(url.searchParams.get("scope")).toBe(ABC_USER_SCOPES);
    expect(url.searchParams.has("code_challenge")).toBe(false);
    expect(row).toMatchObject({ supplier: "ABC Supply", environment: "sandbox", redirect_uri: ABC_CALLBACK_URL, code_verifier_enc: null });
    expect(row["state_hash"]).not.toBe(url.searchParams.get("state"));
  });

  it("fails before network access without explicit environment or the exact callback", async () => {
    process.env["ABC_CLIENT_ID_SANDBOX"] = "new-sandbox-id";
    process.env["ABC_CLIENT_SECRET_SANDBOX"] = "new-sandbox-secret";
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(exchangeSupplierCode("ABC Supply", "code", ABC_CALLBACK_URL)).rejects.toThrow("explicit sandbox or production");
    await expect(exchangeSupplierCode("ABC Supply", "code", `${ABC_CALLBACK_URL}#other`, { environment: "sandbox" })).rejects.toThrow("redirect URI");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refreshes with the bound production application, never the sandbox credentials", async () => {
    process.env["ABC_CLIENT_ID_SANDBOX"] = "sandbox-id";
    process.env["ABC_CLIENT_SECRET_SANDBOX"] = "sandbox-secret";
    process.env["ABC_CLIENT_ID_PRODUCTION"] = "production-id";
    process.env["ABC_CLIENT_SECRET_PRODUCTION"] = "production-secret";
    const fetchMock = vi.fn().mockResolvedValue(tokenResponse()); vi.stubGlobal("fetch", fetchMock);
    await refreshSupplierToken("ABC Supply", "refresh", "production");
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe(ABC_OAUTH.production.tokenUrl);
    expect((init.headers as Record<string, string>)["Authorization"]).toBe(`Basic ${btoa("production-id:production-secret")}`);
    expect(new URLSearchParams(String(init.body)).get("scope")).toBe(ABC_USER_SCOPES);
  });
});
