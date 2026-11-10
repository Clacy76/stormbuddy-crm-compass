import { CLIENT_HAIL_RADIUS_MILES, nearestHail, type StormReport } from "@/lib/noaa";

export interface WatchedLead { id: string; name: string; address: string; lat?: number | undefined; lng?: number | undefined }
export interface LeadHit { lead: WatchedLead & { lat: number; lng: number }; report: StormReport; miles: number }

/** Every lead with coordinates is checked against hail reports; the closest hail within the radius counts as a hit. */
export function findLeadHits(leads: WatchedLead[], reports: StormReport[]): LeadHit[] {
  const hits: LeadHit[] = [];
  for (const lead of leads) {
    if (lead.lat == null || lead.lng == null) continue;
    const hit = nearestHail(lead.lat, lead.lng, reports);
    if (hit) hits.push({ lead: { ...lead, lat: lead.lat, lng: lead.lng }, report: hit.report, miles: hit.miles });
  }
  return hits.sort((a, b) => Number(b.report.magnitude) - Number(a.report.magnitude));
}

/** A fake hail report placed right next to a lead, for trying out alerts when no real storm is around. */
export function simulatedHail(lat: number, lng: number, inches = 1.75): StormReport {
  return { kind: "hail", time: new Date().toISOString().slice(11, 16).replace(":", ""), magnitude: String(Math.round(inches * 100)), location: "Simulated storm", county: "Test", state: "TX", lat: lat + 0.01, lng: lng + 0.01, comments: "SIMULATED — not a real NOAA report" };
}

import type { Lead, MarkerType } from "@/lib/demo-data";
export const MARKER_TYPES: MarkerType[] = ["Hot", "Warm", "Cold", "In progress", "Done"];
/** The roofer's chosen marker wins; otherwise Won = in progress, Lost = done, Proposal/Inspection = hot, Contacted = warm, New = cold. */
export function markerFor(lead: Pick<Lead, "status" | "marker">): MarkerType {
  if (lead.marker) return lead.marker;
  return ({ Won: "In progress", Lost: "Done", Proposal: "Hot", Inspection: "Hot", Contacted: "Warm", New: "Cold" } as const)[lead.status];
}
export const markerClass = (m: MarkerType) => `map-pin-${m.toLowerCase().replace(" ", "-")}`;

/** Reps keep one color each. The roster is sorted by name, so the same rep gets the same color for everyone. */
const REP_COLORS = ["var(--rep-1)", "var(--rep-2)", "var(--rep-3)", "var(--rep-4)", "var(--rep-5)", "var(--rep-6)"];

/** "J. Ortiz" → "JO" — the chip shown on that rep's map pins. */
export function repInitials(rep: string) {
  const parts = rep.replace(/\./g, " ").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

/** Every rep on the team: how many homes they picked and the color their pins carry. */
export function repRoster<T extends { rep?: string | null }>(leads: T[]) {
  const counts = new Map<string, number>();
  for (const l of leads) {
    const rep = l.rep?.trim() || "Unassigned";
    counts.set(rep, (counts.get(rep) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([rep, count], i) => ({ rep, count, color: rep.trim() === "" || rep === "Unassigned" ? "var(--muted-foreground)" : REP_COLORS[i % REP_COLORS.length]! }));
}

/** Look-up table from rep name to color, built from the roster. */
export const repColorMap = (roster: { rep: string; color: string }[]) => Object.fromEntries(roster.map((r) => [r.rep, r.color]));

export interface AddressCheck {
  address: string;
  lat: number;
  lng: number;
  precision: "address" | "city";
  /** Hail inside the watch radius, or null. */
  hit: { report: StormReport; miles: number } | null;
  /** The hit, or the closest hail report anywhere, so the contractor knows how far off the nearest one was. */
  nearest: { report: StormReport; miles: number } | null;
  hailReportsChecked: number;
}

/** "Was this address hit?" — checks one property against the hail reports currently on the map. */
export function checkAddress(address: string, geo: { lat: number; lng: number; precision: "address" | "city" }, reports: StormReport[], radius = CLIENT_HAIL_RADIUS_MILES): AddressCheck {
  const hit = nearestHail(geo.lat, geo.lng, reports, radius);
  return {
    address,
    lat: geo.lat,
    lng: geo.lng,
    precision: geo.precision,
    hit,
    nearest: hit ?? nearestHail(geo.lat, geo.lng, reports, 100_000),
    hailReportsChecked: reports.filter((r) => r.kind === "hail").length,
  };
}
