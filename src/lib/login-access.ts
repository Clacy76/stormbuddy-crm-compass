export interface LoginRecommendation {
  person: string;
  primary: string;
  alternates: readonly string[];
  websiteOnly?: readonly string[];
}

// Owner-supplied recommendations only. Matching a name or email never grants a role.
const RECOMMENDATIONS: readonly LoginRecommendation[] = [
  { person: "Curtis", primary: "mrlacystoyotas@gmail.com", alternates: [], websiteOnly: ["clacy@tothpros.com"] },
  { person: "Will", primary: "whoward@tothpros.com", alternates: ["williamhoward022@gmail.com"] },
  { person: "Arturo", primary: "arturo@stormbuddy.co", alternates: ["turomags@gmail.com", "turomags@yahoo.com", "arturo@tothshield.com"] },
];

export const normalizeLoginEmail = (email: string | null | undefined) => (email ?? "").trim().toLowerCase();

/** Returns only the signed-in person's owner-supplied recommendation, never another person's account list. */
export function loginRecommendationFor(email: string | null | undefined): LoginRecommendation | null {
  const current = normalizeLoginEmail(email);
  return RECOMMENDATIONS.find((r) => r.primary === current || r.alternates.includes(current) || r.websiteOnly?.includes(current)) ?? null;
}

export function isRecommendedPrimary(recommendation: LoginRecommendation | null, email: string): boolean {
  return recommendation?.primary === normalizeLoginEmail(email);
}

/** The request id is not a secret; the 256-bit token is. Combined for a single copy/paste handoff. */
export function consolidationHandoffCode(requestId: string, token: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(requestId) || !/^[a-f0-9]{64}$/i.test(token)) throw new Error("Invalid handoff");
  return `${requestId}.${token.toLowerCase()}`;
}

export function parseConsolidationHandoff(value: string): { requestId: string; token: string } {
  const match = /^([0-9a-f-]{36})\.([a-f0-9]{64})$/i.exec(value.trim());
  if (!match) throw new Error("Paste the complete one-time handoff code from the primary account.");
  return { requestId: match[1]!, token: match[2]!.toLowerCase() };
}

export function newConsolidationToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function recentSignIn(authTime: unknown, now = Date.now()): boolean {
  const seconds = typeof authTime === "number" ? authTime : Number(authTime);
  return Number.isFinite(seconds) && seconds > 0 && now / 1000 - seconds <= 30 * 60 && seconds <= now / 1000 + 60;
}

export const consolidationActionLabel: Record<string, string> = {
  grant: "Will be added",
  already_present: "Already on primary — unchanged",
  granted: "Connected",
  revoked: "Revoked",
  blocked_sandbox: "Supplier sandbox — not eligible",
  blocked_disabled: "Company access disabled",
  blocked_seat: "No open company seat",
};
