import { describe, expect, it } from "vitest";
import { lastMessage, portalState, progressUpdateText, unreadCount } from "./communications";

const msgs = [
  { room_id: "r1", author_id: "me", created_at: "2026-11-16T10:00:00Z" },
  { room_id: "r1", author_id: "cust", created_at: "2026-11-16T11:00:00Z" },
  { room_id: "r1", author_id: "cust", created_at: "2026-11-16T12:00:00Z" },
  { room_id: "r2", author_id: "cust", created_at: "2026-11-16T12:00:00Z" },
];

describe("communications", () => {
  it("counts only others' messages after last read, per room", () => {
    expect(unreadCount(msgs, "r1", "me", null)).toBe(2);
    expect(unreadCount(msgs, "r1", "me", "2026-11-16T11:30:00Z")).toBe(1);
    expect(unreadCount(msgs, "r1", "cust", null)).toBe(1);
  });
  it("finds latest message in room", () => {
    expect(lastMessage(msgs, "r1")?.created_at).toBe("2026-11-16T12:00:00Z");
    expect(lastMessage(msgs, "r9")).toBeUndefined();
  });
  it("progress text names completed and next step, no dollar amounts", () => {
    const t = progressUpdateText(1);
    expect(t).toContain("Inspection scheduled");
    expect(t).toContain("Inspection completed");
    expect(t).not.toMatch(/\$/);
    expect(progressUpdateText(0)).toBe("");
  });
  it("portal state honors revoked and expired links", () => {
    expect(portalState([])).toBe("none");
    expect(portalState([{ accepted_at: "x", revoked_at: null, expires_at: null }])).toBe("active");
    expect(portalState([{ accepted_at: "x", revoked_at: "y", expires_at: null }])).toBe("expired");
    expect(portalState([{ accepted_at: null, revoked_at: null, expires_at: "2000-01-01T00:00:00Z" }])).toBe("expired");
    expect(portalState([{ accepted_at: null, revoked_at: null, expires_at: "2999-01-01T00:00:00Z" }])).toBe("invited");
  });
});
