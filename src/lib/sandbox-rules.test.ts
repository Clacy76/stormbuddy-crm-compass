import { describe, expect, it } from "vitest";
import { demoOrderId, demoRoof, SANDBOX_DAILY_STORMY_LIMIT, stormyCapReached, SANDBOX_BLOCKED, sandboxInviteEmailAllowed } from "./sandbox-rules";
describe("QXO sandbox rules", () => {
  it("caps Stormy at 30 demo messages per day", () => {
    expect(SANDBOX_DAILY_STORMY_LIMIT).toBe(30);
    expect(stormyCapReached(29)).toBe(false);
    expect(stormyCapReached(30)).toBe(true);
  });
  it("demo order numbers always start with DEMO-", () => { expect(demoOrderId("3f2a-91bc-77")).toBe("DEMO-3F2A91BC"); });
  it("sample roofs are deterministic per address and never zero", () => {
    expect(demoRoof("1 Main St")).toEqual(demoRoof("1 MAIN ST"));
    expect(demoRoof("1 Main St").sqft).toBeGreaterThanOrEqual(2200);
  });
  it("blocked message says nothing was charged, sent or ordered", () => { expect(SANDBOX_BLOCKED).toMatch(/charged, sent or ordered/); });
  it("personal invites accept only the invited email, case-insensitively", () => {
    expect(sandboxInviteEmailAllowed({ accountEmail: "Nathan@QXO.com", invitedEmail: "nathan@qxo.com", allowForwarding: false })).toBe(true);
    expect(sandboxInviteEmailAllowed({ accountEmail: "colleague@qxo.com", invitedEmail: "nathan@qxo.com", allowForwarding: false })).toBe(false);
  });
  it("non-forwardable invites cannot have a blank recipient", () => {
    expect(sandboxInviteEmailAllowed({ accountEmail: "nathan@qxo.com", invitedEmail: " ", allowForwarding: false })).toBe(false);
  });
  it("explicitly forwardable invites allow a colleague's email", () => {
    expect(sandboxInviteEmailAllowed({ accountEmail: "colleague@qxo.com", invitedEmail: "nathan@qxo.com", allowForwarding: true })).toBe(true);
  });
});
