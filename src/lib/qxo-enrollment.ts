export type CorporateEmail = { email: string; domain: string };

/** Exact ASCII domain matching only: no suffix, substring, wildcard or subdomain matching. */
export function normalizeCorporateEmail(value: string): CorporateEmail | null {
  const email = value.trim().toLowerCase();
  if (email.length > 254 || (email.match(/@/g) ?? []).length !== 1) return null;
  const [local, domain] = email.split("@");
  if (!local || !domain || local.length > 64 || !normalizeExactDomain(domain)) return null;
  return { email, domain };
}

export function normalizeExactDomain(value: string): string | null {
  const domain = value.trim().toLowerCase();
  if (domain.length > 253 || !domain.includes(".") || domain.startsWith(".") || domain.endsWith(".")) return null;
  const labels = domain.split(".");
  if (!labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  return domain;
}

export function emailMatchesExactDomain(value: string, approvedDomain: string): boolean {
  const parsed = normalizeCorporateEmail(value);
  const approved = normalizeExactDomain(approvedDomain);
  return !!parsed && !!approved && parsed.domain === approved;
}

/** Only known first-party return addresses may be embedded in a magic link. */
export function safeQxoRedirect(origin: string): string {
  try {
    const url = new URL(origin);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    const allowed = [
      "newlook.stormbuddy.co",
      "stormbuddy-crm-compass.lovable.app",
      "id-preview--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app",
    ].includes(url.hostname);
    if ((local && url.protocol === "http:") || (allowed && url.protocol === "https:")) {
      return `${url.origin}/qxo-demo`;
    }
  } catch { /* use the fixed production destination */ }
  return "https://newlook.stormbuddy.co/qxo-demo";
}
