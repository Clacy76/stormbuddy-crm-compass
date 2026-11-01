// Pure helpers for matching Buddy Scope uploads to CRM leads.

/** Lowercase, drop punctuation, collapse spaces, shorten common street words. */
export function normalizeAddress(a: string): string {
  const words: Record<string, string> = { street: "st", avenue: "ave", drive: "dr", lane: "ln", road: "rd", court: "ct", boulevard: "blvd", place: "pl", circle: "cir", parkway: "pkwy", north: "n", south: "s", east: "e", west: "w" };
  return a.toLowerCase().replace(/[.,#]/g, " ").split(/\s+/).filter(Boolean).map((w) => words[w] ?? w).join(" ");
}

/** Matches on the street part (before the first comma) so city/state/zip differences don't block a match. */
export function findLeadByAddress<T extends { id: string; address?: string | undefined }>(leads: T[], address: string): T | undefined {
  const street = (s: string) => normalizeAddress(s.split(",")[0] ?? s);
  const target = street(address);
  if (!target) return undefined;
  return leads.find((l) => l.address && street(l.address) === target);
}

export async function hashKey(key: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
