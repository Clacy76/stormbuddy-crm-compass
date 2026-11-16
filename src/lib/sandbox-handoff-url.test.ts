import { describe, expect, it } from "vitest";
import { captureSandboxHandoffLocation, sandboxHandoffEmailRedirect } from "./sandbox-handoff-url";

const handoff = "handoff-body.handoff-signature";

describe("sandbox email handoff return", () => {
  it("puts the complete signed handoff in the email return query", () => {
    const redirect = new URL(sandboxHandoffEmailRedirect("https://newlook.stormbuddy.co", handoff));
    expect(redirect.origin).toBe("https://newlook.stormbuddy.co");
    expect(redirect.pathname).toBe("/sandbox/handoff");
    expect(redirect.searchParams.get("handoff")).toBe(handoff);
  });

  it("captures the original hash handoff and removes it from the visible URL", () => {
    expect(captureSandboxHandoffLocation({ pathname: "/sandbox/handoff", search: "", hash: `#token=${handoff}` })).toEqual({
      token: handoff,
      cleanUrl: "/sandbox/handoff",
    });
  });

  it("recovers the handoff in a new tab while preserving a PKCE auth code", () => {
    expect(captureSandboxHandoffLocation({ pathname: "/sandbox/handoff", search: `?handoff=${encodeURIComponent(handoff)}&code=auth-code`, hash: "" })).toEqual({
      token: handoff,
      cleanUrl: "/sandbox/handoff?code=auth-code",
    });
  });

  it("keeps implicit auth tokens intact and never mistakes access_token for the handoff", () => {
    const authHash = "#access_token=auth.jwt.value&refresh_token=refresh-value";
    expect(captureSandboxHandoffLocation({ pathname: "/sandbox/handoff", search: `?handoff=${encodeURIComponent(handoff)}`, hash: authHash })).toEqual({
      token: handoff,
      cleanUrl: `/sandbox/handoff${authHash}`,
    });
    expect(captureSandboxHandoffLocation({ pathname: "/sandbox/handoff", search: "", hash: authHash })).toEqual({
      token: null,
      cleanUrl: `/sandbox/handoff${authHash}`,
    });
  });

  it("preserves unrelated return parameters while removing only handoff credentials", () => {
    expect(captureSandboxHandoffLocation({ pathname: "/sandbox/handoff", search: `?code=auth-code&handoff=${encodeURIComponent(handoff)}`, hash: `#token=obsolete&access_token=auth.jwt.value` })).toEqual({
      token: handoff,
      cleanUrl: "/sandbox/handoff?code=auth-code#access_token=auth.jwt.value",
    });
  });
});
