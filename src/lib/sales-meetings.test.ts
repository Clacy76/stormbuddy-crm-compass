import { describe, expect, it } from "vitest";
import { meetingConnectError, meetingAssignedToUser, meetingsForBriefing, safeMeetingAuthorizationUrl, validManualMeetingUrl, validateSalesMeeting, zonedTimeToUtc, type SalesMeeting, type SalesMeetingInput } from "./sales-meetings";

const valid: SalesMeetingInput = { provider: "manual", title: "Morning sales huddle", date: "2026-11-17", start_time: "08:00", end_time: "08:30", timezone: "America/Chicago", agenda: "Review today's plan", audience_type: "company", team_id: null, member_ids: [], manual_url: "https://meet.example.com/team" };
const meeting: SalesMeeting = { id: "m1", company_id: "c1", host_user_id: "host", provider: "microsoft_teams", provider_meeting_id: "p1", join_url: "https://teams.microsoft.com/meet/1", title: "Huddle", starts_at: "2026-11-16T20:00:00.000Z", ends_at: "2026-11-16T21:00:00.000Z", timezone: "America/Chicago", agenda: "", status: "published", audience_type: "members", team_id: null, member_ids: ["staff"], created_at: "2026-11-16T00:00:00Z", updated_at: "2026-11-16T00:00:00Z" };

describe("company sales meetings", () => {
  it("converts Central wall time to UTC and rejects nonexistent DST times", () => {
    expect(zonedTimeToUtc("2026-11-17", "08:00", "America/Chicago")).toBe("2026-11-17T14:00:00.000Z");
    expect(() => zonedTimeToUtc("2026-03-08", "02:30", "America/Chicago")).toThrow("does not exist");
  });
  it("accepts only explicit HTTPS manual links", () => {
    expect(validManualMeetingUrl(valid.manual_url)).toBe(true);
    expect(validManualMeetingUrl("http://meet.example.com")).toBe(false);
    expect(validManualMeetingUrl("javascript:alert(1)")).toBe(false);
  });
  it("validates Zoom as a real provider without requiring a manual URL", () => {
    expect(validateSalesMeeting({ ...valid, provider: "zoom", manual_url: "" })).toEqual([]);
    expect(validateSalesMeeting({ ...valid, provider: "zoom", manual_url: "", agenda: "x".repeat(2001) })).toContain("Zoom agendas must be 2,000 characters or fewer.");
  });
  it("validates audience, title and schedule", () => {
    expect(validateSalesMeeting({ ...valid, title: "" })).toContain("Enter a meeting title of 160 characters or fewer.");
    expect(validateSalesMeeting({ ...valid, audience_type: "team" })).toContain("Choose a team.");
    expect(validateSalesMeeting({ ...valid, start_time: "09:00", end_time: "08:30" })).toContain("End time must be after start time.");
  });
  it("opens only the official provider authorization addresses", () => {
    expect(safeMeetingAuthorizationUrl("zoom", "https://zoom.us/oauth/authorize?response_type=code&client_id=abc")).toContain("zoom.us/oauth/authorize");
    expect(safeMeetingAuthorizationUrl("microsoft_teams", "https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=abc")).toContain("login.microsoftonline.com");
    expect(() => safeMeetingAuthorizationUrl("zoom", "https://attacker.example/oauth/authorize")).toThrow("unrecognized");
    expect(() => safeMeetingAuthorizationUrl("microsoft_teams", "https://zoom.us/oauth/authorize")).toThrow("unrecognized");
  });
  it("shows published meetings only to host or assigned recipients in the Briefing window", () => {
    const now = new Date("2026-11-16T20:15:00.000Z");
    expect(meetingAssignedToUser(meeting, [], "host")).toBe(true);
    expect(meetingAssignedToUser(meeting, [], "manager")).toBe(false);
    expect(meetingsForBriefing([meeting], [{ meeting_id: "m1", user_id: "staff" }], "staff", now)).toHaveLength(1);
    expect(meetingsForBriefing([meeting], [], "staff", now)).toHaveLength(0);
    expect(meetingsForBriefing([{ ...meeting, status: "draft" }], [{ meeting_id: "m1", user_id: "staff" }], "staff", now)).toHaveLength(0);
  });
  it("maps Microsoft admin-consent and personal-account denials to honest guidance", () => {
    expect(meetingConnectError(new Error("MEETING_OAUTH:AADSTS65001"))).toContain("administrator approval");
    expect(meetingConnectError(new Error("MEETING_OAUTH:access_denied"))).toContain("Personal Microsoft accounts");
    expect(meetingConnectError(new Error("MEETING_OAUTH:weird"))).toContain("No host account was saved");
  });
  it("maps Zoom denial, callback, credential and expiry failures without exposing details", () => {
    expect(meetingConnectError(new Error("MEETING_OAUTH:access_denied"), "zoom")).toContain("denied or cancelled");
    expect(meetingConnectError(new Error("ZOOM_PROVIDER:authorize:400:4709"), "zoom")).toContain("https://newlook.stormbuddy.co/api/oauth/meetings/return");
    expect(meetingConnectError(new Error("ZOOM_PROVIDER:authorize:401:invalid_client"), "zoom")).toContain("ZOOM_CLIENT_ID");
    expect(meetingConnectError(new Error("MEETING_OAUTH:untrusted-description"), "zoom")).toBe("Zoom could not connect this host account. No host account was saved.");
  });
});
