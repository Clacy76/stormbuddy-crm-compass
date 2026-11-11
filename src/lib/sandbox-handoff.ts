/** Verifies website (stormbuddy.co) sandbox handoff tokens: base64url(JSON).base64url(HMAC-SHA256(body)). */
export type HandoffClaims = { v: 1; iss: string; aud: string; partner: string; code_id: string | null; email: string | null; iat: number; exp: number; jti: string };
export const HANDOFF_ISS = "stormbuddy.co";
export const HANDOFF_AUD = "stormbuddy-crm-sandbox";
export const MAX_LIFETIME_S = 300;
export const CLOCK_SKEW_S = 60;
export const PARTNERS = ["qxo", "srs", "abc"] as const;

const fromB64url = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

export async function verifyHandoff(token: string, secret: string, nowS = Math.floor(Date.now() / 1000)): Promise<{ ok: true; claims: HandoffClaims } | { ok: false; reason: string }> {
  if (secret.length < 32) return { ok: false, reason: "not_configured" };
  const parts = token.split(".") as [string, string];
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]+$/.test(parts[1]) || token.length > 4096) return { ok: false, reason: "malformed" };
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  let sig: Uint8Array<ArrayBuffer>;
  try { sig = fromB64url(parts[1]); } catch { return { ok: false, reason: "malformed" }; }
  if (!(await crypto.subtle.verify("HMAC", key, sig, enc.encode(parts[0])))) return { ok: false, reason: "bad_signature" };
  let c: HandoffClaims;
  try { c = JSON.parse(new TextDecoder().decode(fromB64url(parts[0]))); } catch { return { ok: false, reason: "malformed" }; }
  if (c.v !== 1 || c.iss !== HANDOFF_ISS || c.aud !== HANDOFF_AUD) return { ok: false, reason: "wrong_audience" };
  if (!PARTNERS.includes(c.partner as (typeof PARTNERS)[number])) return { ok: false, reason: "unknown_partner" };
  if (typeof c.jti !== "string" || !/^[0-9a-f-]{36}$/i.test(c.jti)) return { ok: false, reason: "malformed" };
  if (!Number.isInteger(c.iat) || !Number.isInteger(c.exp) || c.exp - c.iat > MAX_LIFETIME_S || c.exp <= c.iat) return { ok: false, reason: "bad_lifetime" };
  if (c.iat > nowS + CLOCK_SKEW_S) return { ok: false, reason: "not_yet_valid" };
  if (c.exp <= nowS) return { ok: false, reason: "expired" };
  if (c.email !== null && (typeof c.email !== "string" || !c.email.includes("@"))) return { ok: false, reason: "malformed" };
  return { ok: true, claims: c };
}
