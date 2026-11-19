import { afterEach, describe, expect, it, vi } from "vitest";
import { authenticateSrsClientCredentials } from "./supplier-auth.server";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("SRS server authentication", () => {
  it("posts JSON client credentials to the environment token endpoint without browser OAuth or Basic auth", async () => {
    vi.stubEnv("SRS_CLIENT_ID", "test-client");
    vi.stubEnv("SRS_CLIENT_SECRET", "test-secret");
    vi.stubEnv("SRS_API_BASE_SANDBOX", "https://services-qa.roofhub.pro");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ access_token: "fictional-test-token", expires_in: 86400 }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await authenticateSrsClientCredentials("sandbox");

    expect(result.access_token).toBe("fictional-test-token");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://services-qa.roofhub.pro/authentication/token");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("manual");
    expect(init.headers).toEqual({ "Content-Type": "application/json", Accept: "application/json" });
    expect(JSON.parse(String(init.body))).toEqual({ client_id: "test-client", client_secret: "test-secret", grant_type: "client_credentials", scope: "ALL" });
    expect(init.headers).not.toHaveProperty("Authorization");
  });
});
