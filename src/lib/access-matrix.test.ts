import { describe, expect, it } from "vitest";
import { inviteState, measurementBlocker, nearMissEmail } from "./access-matrix";

describe("nearMissEmail", () => {
  it("flags arturo@topshield.com against arturo@tothshield.com", () => expect(nearMissEmail("arturo@topshield.com", ["arturo@tothshield.com"])).toBe("arturo@tothshield.com"));
  it("does not flag an exact match", () => expect(nearMissEmail("arturo@tothshield.com", ["arturo@tothshield.com"])).toBeNull());
  it("does not flag a different mailbox name", () => expect(nearMissEmail("bob@tothshield.com", ["arturo@tothshield.com"])).toBeNull());
});
describe("inviteState", () => {
  const now = Date.parse("2026-11-17T12:00:00Z");
  it("pending until Nov 22", () => expect(inviteState({ expires_at: "2026-11-22T00:00:00Z" }, now)).toBe("pending"));
  it("revoked wins", () => expect(inviteState({ revoked_at: "x", expires_at: "2026-11-22T00:00:00Z" }, now)).toBe("revoked"));
  it("expired after expiry", () => expect(inviteState({ expires_at: "2026-11-16T00:00:00Z" }, now)).toBe("expired"));
});
describe("measurementBlocker", () => {
  const base = { isMember: true, canEditLeads: true, isSandbox: false, hasSubscription: false, hasOwnerGrant: false, providerKeyConfigured: true };
  it("blocks without subscription or grant", () => expect(measurementBlocker(base).ready).toBe(false));
  it("allows with owner grant", () => expect(measurementBlocker({ ...base, hasOwnerGrant: true }).ready).toBe(true));
  it("non-member blocked even with grant", () => expect(measurementBlocker({ ...base, isMember: false, hasOwnerGrant: true }).ready).toBe(false));
  it("missing provider key blocks", () => expect(measurementBlocker({ ...base, hasSubscription: true, providerKeyConfigured: false }).ready).toBe(false));
});

import { accountOperational, effectiveScope } from "./access-matrix";
describe("effectiveScope mirrors has_perm", () => {
  it("company override beats default", () => expect(effectiveScope({ role: "sales", operational: true, override: "none", defaultScope: "own" })).toBe("none"));
  it("falls back to default_scope without override", () => expect(effectiveScope({ role: "sales", operational: true, override: null, defaultScope: "own" })).toBe("own"));
  it("owner is always company scope even with override", () => expect(effectiveScope({ role: "owner", operational: true, override: "none", defaultScope: "none" })).toBe("company"));
  it("disabled account is none", () => expect(effectiveScope({ role: "owner", operational: false, override: null, defaultScope: "company" })).toBe("none"));
});
describe("accountOperational", () => {
  it("global disable blocks every company", () => expect(accountOperational([{ scope: "global", company_id: null, account_enabled: false }], "a")).toBe(false));
  it("other company's disable does not block", () => expect(accountOperational([{ scope: "company", company_id: "b", account_enabled: false }], "a")).toBe(true));
});
