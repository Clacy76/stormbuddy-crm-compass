/** Pure lead lookup + duplicate rules shared by Stormy's server tools, the chat and tests. */
export interface LeadLike { id: string; name?: unknown; address?: unknown; phone?: unknown; email?: unknown; status?: unknown; rep?: unknown; value?: unknown }

const norm = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-10);
/** "123 Main St, Dallas TX" -> "123mainst" (street part only, suffix-insensitive). */
export const streetKey = (address: unknown) =>
  norm(String(address ?? "").split(",")[0]).replace(/(street|st|drive|dr|road|rd|lane|ln|avenue|ave|court|ct|boulevard|blvd|circle|cir|way|place|pl)$/, "");

/** Ranked matches for a name, street address or phone. Exact phone/street beat name; empty query matches nothing. */
export function matchLeads<T extends LeadLike>(leads: T[], query: string, limit = 5): T[] {
  const q = query.trim();
  if (q.length < 2) return [];
  const qn = norm(q), qd = digits(q), qs = streetKey(q);
  const scored = leads.map((l) => {
    let s = 0;
    if (qd.length >= 7 && digits(l.phone) === qd) s = 100;
    else if (qs.length >= 4 && /\d/.test(qs) && streetKey(l.address) === qs) s = 90;
    else if (norm(l.name) === qn) s = 80;
    else if (qn.length >= 3 && norm(l.name).includes(qn)) s = 60;
    else if (qn.length >= 4 && /\d/.test(qn) && norm(l.address).includes(qn)) s = 50;
    else {
      const words = q.toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
      if (words.length > 1 && words.every((w) => norm(l.name).includes(norm(w)))) s = 40;
    }
    return { l, s };
  });
  return scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.l);
}

/** An existing lead at the same street address (any name) — creating another would be a duplicate. */
export function findDuplicateLead<T extends LeadLike>(leads: T[], name: string, address: string): T | undefined {
  const k = streetKey(address);
  if (k.length < 4) return undefined;
  return leads.find((l) => streetKey(l.address) === k) ?? undefined;
}

/** Hail days in a date window from per-day band sizes (0.5/1/3/10 mi). Newest first. */
export function hailInWindow(days: { day: string; bands: (number | null)[] }[], from?: string, to?: string) {
  return days
    .filter((d) => (!from || d.day >= from) && (!to || d.day <= to) && d.bands.some((b) => b != null))
    .sort((a, b) => b.day.localeCompare(a.day))
    .map((d) => ({ day: d.day, atHomeInches: d.bands[0] ?? null, within1MiInches: d.bands[1] ?? null, within3MiInches: d.bands[2] ?? null, within10MiInches: d.bands[3] ?? null }));
}
