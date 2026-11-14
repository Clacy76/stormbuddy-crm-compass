/** QXO partner sandbox rules. Pure so they can be tested; the server and database enforce them. */
export function normalizeSandboxCode(value: string): string {
  const code = value.trim().toUpperCase();
  if (code.length < 3 || code.length > 128) throw new Error("Enter a valid sandbox code.");
  if (code.startsWith("QXO-")) throw new Error("QXO uses verified corporate email enrollment.");
  return code;
}
export const SANDBOX_DAILY_STORMY_LIMIT = 30;
export const SANDBOX_BLOCKED = "Demo mode — this action is simulated. Nothing was charged, sent or ordered.";
export function stormyCapReached(usedToday: number, limit = SANDBOX_DAILY_STORMY_LIMIT) { return usedToday >= limit; }

export function sandboxInviteEmailAllowed(input: { accountEmail: string; invitedEmail: string; allowForwarding: boolean }) {
  if (input.allowForwarding) return true;
  const invited = input.invitedEmail.trim().toLowerCase();
  return invited.length > 0 && input.accountEmail.trim().toLowerCase() === invited;
}

/** Deterministic sample roof for an address, so demos never call Google. Clearly a sample, not a measurement. */
export function demoRoof(address: string) {
  let h = 0; for (const c of address.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const sqft = 2200 + (h % 2600);
  const pitch = [18.43, 22.62, 26.57, 33.69][h % 4] ?? 22.62;
  return { sqft, pitch_degrees: pitch, facets: 6 + (h % 9) };
}
export const demoOrderId = (seed: string) => "DEMO-" + seed.replace(/[^a-z0-9]/gi, "").slice(0, 8).toUpperCase();
export const DEMO_QXO_CATALOG = [
  { itemNumber: "DEMO-SH-01", name: "Architectural shingle bundle (demo)", uoms: ["BD"], price: 42.5 },
  { itemNumber: "DEMO-UL-02", name: "Synthetic underlayment roll (demo)", uoms: ["RL"], price: 118 },
  { itemNumber: "DEMO-RH-03", name: "Ridge cap bundle (demo)", uoms: ["BD"], price: 64 },
  { itemNumber: "DEMO-DE-04", name: "Drip edge 10 ft (demo)", uoms: ["PC"], price: 9.25 },
  { itemNumber: "DEMO-IW-05", name: "Ice & water shield roll (demo)", uoms: ["RL"], price: 96 },
  { itemNumber: "DEMO-TPO-06", name: "TPO membrane 60 mil roll (demo)", uoms: ["RL"], price: 640 },
];
