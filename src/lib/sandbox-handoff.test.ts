import { describe, expect, it } from "vitest";
import { verifyHandoff } from "./sandbox-handoff";
const S = "x".repeat(40);
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function sign(p: object, secret = S) { const e = new TextEncoder(); const body = b64(e.encode(JSON.stringify(p))); const k = await crypto.subtle.importKey("raw", e.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return `${body}.${b64(await crypto.subtle.sign("HMAC", k, e.encode(body)))}`; }
const now = 1_800_000_000;
const base = { v: 1, iss: "stormbuddy.co", aud: "stormbuddy-crm-sandbox", partner: "qxo", code_id: "c1", email: "a@qxo.com", iat: now, exp: now + 120, jti: "123e4567-e89b-12d3-a456-426614174000" };
describe("website sandbox handoff", () => {
  it("accepts a token signed exactly like the website", async () => expect((await verifyHandoff(await sign(base), S, now + 10)).ok).toBe(true));
  it("rejects a wrong secret", async () => expect(await verifyHandoff(await sign(base, "y".repeat(40)), S, now)).toEqual({ ok: false, reason: "bad_signature" }));
  it("rejects after the 120-second expiry", async () => expect(await verifyHandoff(await sign(base), S, now + 120)).toEqual({ ok: false, reason: "expired" }));
  it("rejects another audience", async () => expect(await verifyHandoff(await sign({ ...base, aud: "x" }), S, now)).toEqual({ ok: false, reason: "wrong_audience" }));
  it("rejects lifetimes over 5 minutes", async () => expect(await verifyHandoff(await sign({ ...base, exp: now + 3600 }), S, now)).toEqual({ ok: false, reason: "bad_lifetime" }));
  it("fails closed without a 32+ char secret", async () => expect(await verifyHandoff(await sign(base), "short", now)).toEqual({ ok: false, reason: "not_configured" }));
  it("rejects unknown partners", async () => expect(await verifyHandoff(await sign({ ...base, partner: "acme" }), S, now)).toEqual({ ok: false, reason: "unknown_partner" }));
});
