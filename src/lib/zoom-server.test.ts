import { describe, expect, it, vi } from "vitest";
import { createZoomApiMeeting, exchangeZoomAuthorizationCode, refreshZoomAccessToken, revokeZoomAccessToken, verifyZoomHost } from "./zoom.server";
import type { ZoomTokenBundle } from "./zoom";

const credentials = { clientId: "synthetic-client", clientSecret: "synthetic-secret" };
const tokens: ZoomTokenBundle = { accessToken: "synthetic-access", refreshToken: "synthetic-refresh", expiresAt: Date.now() + 3_600_000 };
const tokenPayload = { access_token: "new-access", refresh_token: "new-refresh", expires_in: 3600, scope: "user:read:user meeting:write:meeting" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("Zoom server-side HTTP contract", () => {
  it("exchanges a code with Basic auth and form fields, never a browser secret", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(tokenPayload));
    const result = await exchangeZoomAuthorizationCode(credentials, "one-time-code", "https://newlook.stormbuddy.co/api/oauth/meetings/return", fetchMock);
    expect(result).toEqual({ accessToken: "new-access", refreshToken: "new-refresh", expiresAt: result.expiresAt });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://zoom.us/oauth/token");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("manual");
    expect((init.headers as Record<string, string>)['Authorization']).toBe(`Basic ${Buffer.from("synthetic-client:synthetic-secret").toString("base64")}`);
    expect(new URLSearchParams(String(init.body)).get("code")).toBe("one-time-code");
    expect(new URLSearchParams(String(init.body)).get("redirect_uri")).toBe("https://newlook.stormbuddy.co/api/oauth/meetings/return");
  });

  it("uses the latest rotating refresh token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(tokenPayload));
    await refreshZoomAccessToken(credentials, "latest-refresh", fetchMock);
    const body = new URLSearchParams(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body));
    expect(body.get("grant_type")).toBe("refresh_token");
    expect(body.get("refresh_token")).toBe("latest-refresh");
  });

  it("verifies the profile and creates only the explicit scheduled meeting request", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ id: "zoom-user", first_name: "Ada", last_name: "Lovelace" }))
      .mockResolvedValueOnce(json({ id: 98765432101, join_url: "https://company.zoom.us/j/123" }));
    expect(await verifyZoomHost(tokens, fetchMock)).toBe("Ada Lovelace");
    const created = await createZoomApiMeeting(tokens, { title: "Huddle", starts_at: "2026-11-20T14:00:00Z", ends_at: "2026-11-20T15:00:00Z", timezone: "America/Chicago", agenda: "Plan" }, fetchMock);
    expect(created.id).toBe("98765432101");
    const [profileUrl, profileInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(profileUrl).toBe("https://api.zoom.us/v2/users/me");
    expect((profileInit.headers as Record<string, string>)['Authorization']).toBe("Bearer synthetic-access");
    const [meetingUrl, meetingInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(meetingUrl).toBe("https://api.zoom.us/v2/users/me/meetings");
    expect(meetingInit.method).toBe("POST");
    expect(JSON.parse(String(meetingInit.body))).toMatchObject({ topic: "Huddle", type: 2, duration: 60, start_time: "2026-11-20T08:00:00", timezone: "America/Chicago" });
  });

  it("revokes the access token on the official server endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ status: "success" }));
    await revokeZoomAccessToken(credentials, "synthetic-access", fetchMock);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://zoom.us/oauth/revoke");
    expect(init.method).toBe("POST");
    expect(new URLSearchParams(String(init.body)).get("token")).toBe("synthetic-access");
  });

  it("does not turn provider failures into successful connections", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ error: "invalid_client" }, 401));
    await expect(exchangeZoomAuthorizationCode(credentials, "bad", "https://newlook.stormbuddy.co/api/oauth/meetings/return", fetchMock)).rejects.toThrow("ZOOM_PROVIDER:authorize:401:invalid_client");
  });
});
