// Pure helpers for what Stormy gathers before writing a proposal.
import { HAIL_BANDS_MILES } from "@/lib/hail-calibrate";

export interface DayBands { day: string; bands: (number | null)[] }

/** Two-year hail summary for a proposal: impact days (hail within 3 mi), biggest at the home, most recent. */
export function proposalHailSummary(days: DayBands[]) {
  const homeIdx = 0; // 0.5 mi band = "at home"
  const impactIdx = HAIL_BANDS_MILES.findIndex((m) => m === 3);
  const impact = days
    .filter((d) => d.bands.slice(0, impactIdx + 1).some((b) => b != null))
    .sort((a, b) => b.day.localeCompare(a.day));
  let biggestAtHome: { day: string; inches: number } | null = null;
  for (const d of impact) {
    const s = d.bands[homeIdx];
    if (s != null && (!biggestAtHome || s > biggestAtHome.inches)) biggestAtHome = { day: d.day, inches: s };
  }
  return {
    impactDays: impact.length,
    mostRecent: impact[0]?.day ?? null,
    biggestAtHome,
    dates: impact.slice(0, 8).map((d) => ({ day: d.day, atHome: d.bands[0], within1mi: d.bands[1], within3mi: d.bands[impactIdx] })),
  };
}

/** Photo names that go on the proposal: chat attachments first, then the lead's saved photos, no repeats. */
export function mergePhotoNames(chat: string[], saved: string[]): string[] {
  return [...new Set([...chat, ...saved].map((s) => s.trim()).filter(Boolean))];
}
