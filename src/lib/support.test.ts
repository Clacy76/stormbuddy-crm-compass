import { describe, expect, it } from "vitest";
import { validateSupportReply, validateSupportRequest, visibleSupportMessage, type SupportMessage } from "./support";

describe("live support rules", () => {
  it("requires a useful bounded subject and details", () => {
    expect(validateSupportRequest("ab", "")).toHaveLength(2);
    expect(validateSupportRequest("Cannot accept invite", "The invited user sees an expired message.")).toEqual([]);
    expect(validateSupportRequest("x".repeat(161), "Details")).toHaveLength(1);
    expect(validateSupportRequest("Valid subject", "x".repeat(8001))).toHaveLength(1);
  });

  it("rejects empty and oversized replies", () => {
    expect(validateSupportReply(" ")).toBe(false);
    expect(validateSupportReply("We are reviewing this now.")).toBe(true);
    expect(validateSupportReply("x".repeat(8001))).toBe(false);
  });

  it("never exposes staff-only notes to a requester", () => {
    const message: SupportMessage = { id: "m1", ticket_id: "t1", author_id: "staff", body: "Private", internal: true, created_at: "2026-11-16T00:00:00Z" };
    expect(visibleSupportMessage(message, "requester", false)).toBe(false);
    expect(visibleSupportMessage(message, "staff", true)).toBe(true);
    expect(visibleSupportMessage(message, "staff", false)).toBe(true);
    expect(visibleSupportMessage({ ...message, internal: false }, "requester", false)).toBe(true);
  });
});
