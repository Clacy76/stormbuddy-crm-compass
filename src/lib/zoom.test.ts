import { describe, expect, it } from "vitest";
import {
  ZOOM_PRODUCTION_CALLBACK,
  parseZoomTokenBundle,
  serializeZoomTokenBundle,
  zoomAccountLabel,
  zoomAuthorizationUrl,
  zoomMeetingRequest,
  zoomMeetingResult,
  zoomScopesGranted,
  zoomTokenBundleFromResponse,
  zoomTokenNeedsRefresh,
} from "./zoom";

const tokenResponse = {
  access_token: "synthetic-access",
  refresh_token: "synthetic-refresh",
  expires_in: 3600,
  scope: "user:read:user meeting:write:meeting",
};

describe("Zoom General OAuth contract", () => {
  it("builds the official authorization URL with the exact callback and state", () => {
    const url = new URL(zoomAuthorizationUrl({ clientId: "public-client", redirectUri: ZOOM_PRODUCTION_CALLBACK, state: "state-123" }));
    expect(url.origin + url.pathname).toBe("https://zoom.us/oauth/authorize");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe("public-client");
    expect(url.searchParams.get("redirect_uri")).toBe(ZOOM_PRODUCTION_CALLBACK);
    expect(url.searchParams.get("state")).toBe("state-123");
    expect(url.searchParams.has("client_secret")).toBe(false);
  });

  it("requires both granular user-level scopes before saving tokens", () => {
    expect(zoomScopesGranted(tokenResponse.scope)).toBe(true);
    expect(zoomScopesGranted("user:read:user:admin meeting:write:meeting:admin")).toBe(false);
    expect(() => zoomTokenBundleFromResponse({ ...tokenResponse, scope: "user:read:user" })).toThrow("ZOOM_SCOPE");
  });

  it("stores the latest refresh token and refreshes one minute before expiry", () => {
    const now = Date.parse("2026-11-19T14:00:00Z");
    const tokens = zoomTokenBundleFromResponse(tokenResponse, now);
    expect(tokens).toEqual({ accessToken: "synthetic-access", refreshToken: "synthetic-refresh", expiresAt: now + 3_600_000 });
    expect(zoomTokenNeedsRefresh(tokens, now + 3_539_000)).toBe(false);
    expect(zoomTokenNeedsRefresh(tokens, now + 3_540_000)).toBe(true);
    expect(parseZoomTokenBundle(serializeZoomTokenBundle(tokens))).toEqual(tokens);
    expect(() => parseZoomTokenBundle("not-json")).toThrow("RECONNECT");
  });

  it("creates a scheduled meeting in the host timezone with a waiting room", () => {
    expect(zoomMeetingRequest({
      title: "Sales huddle",
      starts_at: "2026-11-20T14:00:00.000Z",
      ends_at: "2026-11-20T14:30:00.000Z",
      timezone: "America/Chicago",
      agenda: "Review pipeline",
    })).toEqual({
      topic: "Sales huddle",
      type: 2,
      start_time: "2026-11-20T08:00:00",
      duration: 30,
      timezone: "America/Chicago",
      agenda: "Review pipeline",
      settings: { waiting_room: true, join_before_host: false },
    });
  });

  it("accepts only a provider meeting ID and an HTTPS Zoom join URL", () => {
    expect(zoomMeetingResult({ id: 92674392836, join_url: "https://company.zoom.us/j/123" })).toEqual({ id: "92674392836", joinUrl: "https://company.zoom.us/j/123" });
    expect(() => zoomMeetingResult({ id: 123, join_url: "https://attacker.example/j/123" })).toThrow("unverified");
    expect(() => zoomMeetingResult({ join_url: "https://company.zoom.us/j/123" })).toThrow("meeting ID");
  });

  it("verifies the Zoom profile before labeling the company host", () => {
    expect(zoomAccountLabel({ id: "zoom-user", first_name: "Ada", last_name: "Lovelace", email: "ada@example.com" })).toBe("Ada Lovelace");
    expect(() => zoomAccountLabel({ email: "ada@example.com" })).toThrow("did not verify");
  });
});
