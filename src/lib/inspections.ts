import type { InspectionAttachment } from "@/lib/inspection-photos";

export const INSPECTION_CONDITIONS = ["Good", "Fair", "Poor", "Needs replacement"] as const;

export interface HealthReport {
  id: string;
  leadId: string;
  customer: string;
  address: string;
  date: string;
  inspector: string;
  condition: (typeof INSPECTION_CONDITIONS)[number];
  damage: string[];
  notes: string;
  measurements: string;
  recommended: string;
  /** Original embedded photos remain supported for existing inspection records. */
  photos: string[];
  /** New photos live in private storage and are bound to this inspection ID. */
  attachments?: InspectionAttachment[];
}

export function normalizeReport(report: HealthReport): HealthReport {
  return { ...report, damage: report.damage ?? [], photos: report.photos ?? [], attachments: report.attachments ?? [] };
}

/** The authorized lead ID is authoritative; same-name customers and stale snapshots never choose a record. */
export function withInspectionLead<T extends { leadId: string; customer: string; address: string }>(
  report: T,
  lead: { id: string; name: string; address: string },
): T {
  return { ...report, leadId: lead.id, customer: lead.name, address: lead.address };
}

export function inspectionsForLead<T extends { leadId: string }>(reports: T[], leadId: string): T[] {
  return leadId ? reports.filter((report) => report.leadId === leadId) : [];
}
