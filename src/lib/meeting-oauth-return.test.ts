import { describe, expect, it } from "vitest";
import { parseMeetingOAuthReturn } from "./meeting-oauth-return";

describe("meeting OAuth return parsing", () => {
  it("requires both Zoom's code and anti-forgery state", () => {
    expect(parseMeetingOAuthReturn("https://newlook.stormbuddy.co/api/oauth/meetings/return?code=one-time&state=abc")).toEqual({ success: true, connectorId: "zoom", code: "one-time", state: "abc", error: null });
    expect(parseMeetingOAuthReturn("https://newlook.stormbuddy.co/api/oauth/meetings/return?code=one-time").success).toBe(false);
    expect(parseMeetingOAuthReturn("https://newlook.stormbuddy.co/api/oauth/meetings/return?state=abc").success).toBe(false);
  });

  it("relays a bounded Zoom denial without treating it as success", () => {
    const result = parseMeetingOAuthReturn(`https://newlook.stormbuddy.co/api/oauth/meetings/return?error=access_denied&state=abc`);
    expect(result).toMatchObject({ success: false, connectorId: "zoom", code: null, state: "abc", error: "access_denied" });
  });

  it("preserves the Teams connector-gateway code and offline-access outcomes", () => {
    expect(parseMeetingOAuthReturn("https://newlook.stormbuddy.co/api/oauth/meetings/return?success=true&connector_id=microsoft_teams&code=gateway-code&state=abc")).toMatchObject({ success: true, connectorId: "microsoft_teams", code: "gateway-code", state: "abc" });
    expect(parseMeetingOAuthReturn("https://newlook.stormbuddy.co/api/oauth/meetings/return?success=true&connector_id=microsoft_teams&offline_access_allowed=false")).toMatchObject({ success: true, code: null });
  });
});
