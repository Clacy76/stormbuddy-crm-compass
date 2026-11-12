import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abcRequest } from "./abc.server";

const auth = vi.hoisted(() => ({ validSupplierToken: vi.fn() }));
vi.mock("./supplier-auth.server", () => auth);

beforeEach(() => { auth.validSupplierToken.mockReset(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("ABC server request boundary", () => {
  it("uses the bound company token and official sandbox host without exposing credentials", async () => {
    auth.validSupplierToken.mockResolvedValue({ token: "user-token", environment: "sandbox" });
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [] }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await abcRequest("company-id", "sandbox", "POST", "/api/product/v1/search/items", { filters: [] });
    expect(result.status).toBe(200);
    expect(auth.validSupplierToken).toHaveBeenCalledWith("company-id", "ABC Supply");
    const [url, init] = fetchMock.mock.calls[0]! as [URL, RequestInit];
    expect(url.toString()).toBe("https://partners-sb.abcsupply.com/api/product/v1/search/items");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe("Bearer user-token");
    expect(init.body).toBe(JSON.stringify({ filters: [] }));
  });

  it("fails closed before fetch when the stored connection environment differs", async () => {
    auth.validSupplierToken.mockResolvedValue({ token: "production-token", environment: "production" });
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    const result = await abcRequest("company-id", "sandbox", "GET", "/api/location/v1/branches");
    expect(result.status).toBe(0);
    expect(result.message).toContain("environment changed");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
