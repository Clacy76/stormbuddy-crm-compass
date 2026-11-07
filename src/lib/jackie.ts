// Jackie inbound phone receptionist — pure helpers (no I/O) so they are testable.

export type JackieFields = { name?: string; callbackNumber?: string; address?: string; reason?: string; appointmentRequest?: string };
export type Turn = { who: "caller" | "jackie"; text: string };

export const MAX_TURNS = 12;
export const VOICE = "Google.en-US-Chirp3-HD-Aoede";
export const DISCLOSURE = "This call is transcribed so our team can follow up.";

/** Twilio signature: base64(HMAC-SHA1(authToken, url + sorted key+value pairs)). */
export async function twilioSignature(authToken: string, url: string, params: Record<string, string>): Promise<string> {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(authToken), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
  let s = ""; for (const b of sig) s += String.fromCharCode(b);
  return btoa(s);
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function verifyTwilio(authToken: string, url: string, params: Record<string, string>, header: string | null): Promise<boolean> {
  if (!header) return false;
  return safeEqual(await twilioSignature(authToken, url, params), header);
}

export const xmlEscape = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);

export const say = (text: string) => `<Say voice="${VOICE}">${xmlEscape(text)}</Say>`;
export const twiml = (inner: string) => `<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`;
export function gather(prompt: string, action: string): string {
  return `<Gather input="speech" speechTimeout="auto" speechModel="phone_call" enhanced="true" language="en-US" action="${xmlEscape(action)}" method="POST">${say(prompt)}</Gather>${say("Sorry, I didn't catch that.")}<Redirect method="POST">${xmlEscape(action)}</Redirect>`;
}

/** Normalizes a spoken/entered US phone number to E.164, or undefined. */
export function toE164(v: unknown): string | undefined {
  const d = String(v ?? "").replace(/\D/g, "");
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  return undefined;
}

const clean = (v: unknown, max = 200) => { const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : ""; return s || undefined; };

/** Merges AI-extracted fields over existing ones; empty values never erase what the caller already said. */
export function mergeFields(prev: JackieFields, next: Partial<Record<keyof JackieFields, unknown>>): JackieFields {
  const out: JackieFields = { ...prev };
  const name = clean(next.name, 120); if (name) out.name = name;
  const cb = toE164(next.callbackNumber); if (cb) out.callbackNumber = cb;
  const addr = clean(next.address, 200); if (addr) out.address = addr;
  const reason = clean(next.reason, 400); if (reason) out.reason = reason;
  const appt = clean(next.appointmentRequest, 200); if (appt) out.appointmentRequest = appt;
  return out;
}

export const REQUIRED: (keyof JackieFields)[] = ["name", "callbackNumber", "address", "reason"];
export const missingFields = (f: JackieFields) => REQUIRED.filter((k) => !f[k]);
/** A lead is only created when we have a real name and an address — never invented. */
export const canCreateLead = (f: JackieFields) => !!(f.name && f.address);

/** Billable seconds: only connected (completed) calls count; ringing/failed/no-answer record zero. */
export function billableSeconds(callStatus: string, duration: unknown): number {
  if (callStatus !== "completed") return 0;
  const n = Math.floor(Number(duration));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function cycleStart(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

export function greeting(business: string, agentName = "Jackie", custom?: string | null): string {
  const b = business.trim() || "our roofing team";
  const n = agentName.trim() || "Jackie";
  // The transcription disclosure is always spoken, even with a custom greeting.
  if (custom?.trim()) return `${custom.trim()} ${DISCLOSURE} Can I get your name, please?`;
  return `Thanks for calling ${b}. This is ${n}, the virtual assistant. ${DISCLOSURE} Can I get your name, please?`;
}

/** Parses the AI's JSON reply defensively. */
export function parseAiReply(text: string): { reply: string; fields: Partial<JackieFields>; wantsTransfer: boolean; done: boolean } | null {
  try {
    const j = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
    const reply = clean(j?.reply, 400);
    if (!reply) return null;
    return { reply, fields: (j.fields && typeof j.fields === "object") ? j.fields : {}, wantsTransfer: j.wantsTransfer === true, done: j.done === true };
  } catch { return null; }
}
