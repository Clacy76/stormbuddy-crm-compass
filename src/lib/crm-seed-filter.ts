/**
 * Fictional records that older sign-up flows copied into real companies. Live views hide a saved
 * record only when its id AND identifying fields exactly match a built-in sample, so a real customer
 * is never hidden. Nothing is deleted: hidden rows stay in the database for an owner-approved cleanup.
 */
import { leads, jobs } from "./demo-data";
import { calendarSeed, clientProperties, vendorSeed } from "./crm-demo";

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const keyOf = (kind: string, r: { id?: unknown; name?: unknown; address?: unknown; customer?: unknown; title?: unknown; client?: unknown; email?: unknown }) => {
  switch (kind) {
    case "leads": case "customers": return `${norm(r.id)}|${norm(r.name)}|${norm(r.address)}`;
    case "jobs": return `${norm(r.id)}|${norm(r.customer)}|${norm(r.address)}`;
    case "appointments": return `${norm(r.id)}|${norm(r.title)}|${norm(r.client)}`;
    case "vendors": return `${norm(r.id)}|${norm(r.name)}|${norm(r.email)}`;
    default: return null;
  }
};
const SAMPLE: Record<string, Set<string>> = {
  leads: new Set(leads.map((r) => keyOf("leads", r as never)!)),
  customers: new Set(clientProperties.map((r) => keyOf("customers", r as never)!)),
  jobs: new Set(jobs.map((r) => keyOf("jobs", r as never)!)),
  appointments: new Set(calendarSeed.map((r) => keyOf("appointments", r as never)!)),
  vendors: new Set(vendorSeed.map((r) => keyOf("vendors", r as never)!)),
};
const SAMPLE_THREAD_TEXT = new Set(["hi, could we schedule a roof inspection this week?", "thanks for checking on our home after the storm."]);

export function isSampleRecord(kind: string, data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  if (kind === "messages") {
    const list = (data as { list?: { text?: string }[] }).list ?? [];
    return list.length > 0 && list.length <= 2 && SAMPLE_THREAD_TEXT.has(norm(list[0]?.text));
  }
  const k = keyOf(kind, data as never);
  return !!k && !!SAMPLE[kind]?.has(k);
}
