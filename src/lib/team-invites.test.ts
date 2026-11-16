import { describe, expect, it } from "vitest";
import { canManageCompanyMembers, canShowTeamInviteAction, deliveryLabel, newTeamInviteCode, normalizeTeamEmail, pendingSeatReservations, teamInviteFailureNote, teamInviteStatus, usableSeatLimit, validTeamEmail, workspaceSeatLimit, type TeamInvite } from "./team-invites";
import { permsFor } from "./permissions";

const invite = (patch: Partial<TeamInvite>): TeamInvite => ({
  code: "A".repeat(64), email: "rep@example.com", role: "sales", expires_at: "2026-11-20T00:00:00Z",
  created_at: "2026-11-13T00:00:00Z", used_at: null, revoked_at: null, last_sent_at: null,
  delivery_status: "not_sent", delivery_note: "", ...patch,
});

describe("team invitation rules", () => {
  it("allows only actual company owners and administrators to manage members", () => {
    expect(canManageCompanyMembers("owner")).toBe(true);
    expect(canManageCompanyMembers("admin")).toBe(true);
    for (const role of ["sales", "sales_manager", "pm", "office", "crew"]) expect(canManageCompanyMembers(role)).toBe(false);
  });

  it("does not let a saved admin override turn a salesperson into an inviter", () => {
    const override = { role: "sales", area: "admin", action: "manage", scope: "company" };
    expect(permsFor("sales", [override])("admin", "manage")).toBe("company");
    expect(canManageCompanyMembers("sales")).toBe(false);
  });

  it("hides invitations in sales previews and never trusts a previewed management role", () => {
    expect(canShowTeamInviteAction("owner", "owner")).toBe(true);
    expect(canShowTeamInviteAction("admin", "admin")).toBe(true);
    expect(canShowTeamInviteAction("owner", "sales")).toBe(false);
    expect(canShowTeamInviteAction("owner", "crew")).toBe(false);
    expect(canShowTeamInviteAction("sales", "owner")).toBe(false);
  });

  it("normalizes and validates the invited email", () => {
    expect(normalizeTeamEmail("  Rep@Example.COM ")).toBe("rep@example.com");
    expect(validTeamEmail("rep@example.com")).toBe(true);
    expect(validTeamEmail("not-an-email")).toBe(false);
  });

  it("allows sandbox administrators to invite external email domains", () => {
    expect(validTeamEmail("arturo@external-contractor.net")).toBe(true);
    expect(validTeamEmail("teammate@gmail.com")).toBe(true);
  });

  it("creates a 64-character, 256-bit hexadecimal token", () => {
    const token = newTeamInviteCode();
    expect(token).toMatch(/^[A-F0-9]{64}$/);
    expect(newTeamInviteCode()).not.toBe(token);
  });

  it("distinguishes pending, accepted, revoked and expired invitations", () => {
    const now = new Date("2026-11-13T00:00:00Z");
    expect(teamInviteStatus(invite({}), now)).toBe("pending");
    expect(teamInviteStatus(invite({ used_at: "2026-11-13T01:00:00Z" }), now)).toBe("accepted");
    expect(teamInviteStatus(invite({ revoked_at: "2026-11-13T01:00:00Z" }), now)).toBe("revoked");
    expect(teamInviteStatus(invite({ expires_at: "2026-11-12T23:59:59Z" }), now)).toBe("expired");
  });

  it("counts only pending invitations as reserved seats", () => {
    const now = new Date("2026-11-13T00:00:00Z");
    expect(pendingSeatReservations([invite({}), invite({ used_at: "2026-11-13T00:00:00Z" }), invite({ revoked_at: "2026-11-13T00:00:00Z" })], now)).toBe(1);
  });

  it("uses only current live CRM seat entitlements", () => {
    const row = { environment: "live", status: "active", product_area: "crm", seat_limit: 6, current_period_end: "2026-12-01T00:00:00Z" };
    const now = Date.parse("2026-11-13T00:00:00Z");
    expect(usableSeatLimit([row], now)).toBe(6);
    expect(usableSeatLimit([{ ...row, environment: "sandbox" }], now)).toBeNull();
    expect(usableSeatLimit([{ ...row, status: "canceled" }], now)).toBe(6);
    expect(usableSeatLimit([{ ...row, current_period_end: "2026-11-01T00:00:00Z" }], now)).toBeNull();
  });

  it("never reserves a live paid seat for a sandbox workspace", () => {
    const live = { environment: "live", status: "active", product_area: "crm", seat_limit: 1, current_period_end: "2026-12-01T00:00:00Z" };
    const now = Date.parse("2026-11-13T00:00:00Z");
    expect(workspaceSeatLimit([live], false, now)).toBe(1);
    expect(workspaceSeatLimit([live], true, now)).toBeNull();
  });

  it("does not call sender acceptance guaranteed inbox delivery", () => {
    expect(deliveryLabel("sent")).toBe("Email accepted by sender");
    expect(deliveryLabel("failed")).toBe("Email not sent");
  });

  it("explains that an unverified sender domain blocks email but preserves the invitation", () => {
    const note = teamInviteFailureNote({ code: "domain_not_verified" });
    expect(note).toContain("Invitation saved");
    expect(note).toContain("sender domain needs repair");
    expect(note).toContain("Copy the invitation link");
  });

  it("distinguishes disabled email and sending limits without leaking provider details", () => {
    expect(teamInviteFailureNote({ code: "emails_disabled" })).toContain("currently disabled");
    expect(teamInviteFailureNote({ status: 429 })).toContain("sending limit was reached");
    expect(teamInviteFailureNote(new Error("secret provider response"))).not.toContain("secret provider response");
  });
});

import { publicInviteOrigin, teamInviteLink, teamInviteNeedsDifferentAccount } from "./team-invites";
describe("invite link and wrong-account handling", () => {
  it("builds the same canonical live link as the email", () => {
    expect(teamInviteLink("ab".repeat(32))).toBe(`https://newlook.stormbuddy.co/team-invite/${"AB".repeat(32)}`);
  });
  it("never uses a localhost or preview host for shared invite links", () => {
    for (const host of ["http://localhost:8080", "https://id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app"]) {
      expect(publicInviteOrigin(host)).toBe("https://newlook.stormbuddy.co");
    }
    expect(teamInviteLink("ab".repeat(32))).not.toMatch(/localhost|preview/);
  });
  it("detects a wrong signed-in account so the user is told to sign out", () => {
    expect(teamInviteNeedsDifferentAccount("Sign in with the email address that received this invitation")).toBe(true);
    expect(teamInviteNeedsDifferentAccount("This invitation is invalid, revoked, expired or already used")).toBe(false);
  });
});
