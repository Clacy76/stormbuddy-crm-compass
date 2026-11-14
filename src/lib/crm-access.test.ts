import { describe, expect, it } from "vitest";
import { genericCompanyInviteRequest } from "./crm-access";

describe("supplier-independent CRM access", () => {
  it.each(["COMPANY-123", "SRS-123", "ABC-123", "QXO-123"])("keeps %s on the generic company invitation path", (code) => {
    expect(genericCompanyInviteRequest(` ${code} `)).toEqual({ rpc: "accept_invite", args: { _code: code } });
  });

  it("requires a company invitation code", () => {
    expect(() => genericCompanyInviteRequest("   ")).toThrow("Enter your company invite code.");
  });
});
