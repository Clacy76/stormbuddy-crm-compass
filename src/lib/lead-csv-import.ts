// Pure helpers for bulk lead CSV import: parsing, column mapping, preview and duplicate detection.
// No network or storage here so every rule is testable.
import type { Lead, LeadStatus } from "./demo-data";
import { composeAddress, normalizeState, splitAddress, type PropertyType } from "./lead-address";

export const MAX_IMPORT_ROWS = 2000;

/** RFC 4180 CSV parse: quoted fields, escaped quotes, embedded commas/newlines, BOM, CRLF. */
export function parseCsv(text: string): { rows: string[][]; error?: string } {
  const s = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false, i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i += 2; continue; } quoted = false; i++; continue; }
      field += c; i++; continue;
    }
    if (c === '"' && field === "") { quoted = true; i++; continue; }
    if (c === ",") { row.push(field); field = ""; i++; continue; }
    if (c === "\r" || c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i += c === "\r" && s[i + 1] === "\n" ? 2 : 1; continue; }
    field += c; i++;
  }
  if (quoted) return { rows: [], error: "A quoted cell is never closed. Check the file for a stray quote mark." };
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return { rows: rows.filter((r) => r.some((v) => v.trim() !== "")) };
}

export type ImportField = "externalId" | "name" | "address" | "street" | "city" | "state" | "zip" | "type" | "status" | "value";
export const IMPORT_FIELDS: { key: ImportField; label: string }[] = [
  { key: "externalId", label: "External ID" }, { key: "name", label: "Name" }, { key: "address", label: "Full address" },
  { key: "street", label: "Street" }, { key: "city", label: "City" }, { key: "state", label: "State" }, { key: "zip", label: "ZIP / postal" },
  { key: "type", label: "Property type" }, { key: "status", label: "Status" }, { key: "value", label: "Value" },
];
const ALIASES: Record<ImportField, string[]> = {
  externalId: ["id", "externalid", "leadid", "customerid", "recordid", "clientid", "mls", "mlsid", "listingid"],
  name: ["name", "fullname", "customer", "customername", "client", "clientname", "owner", "ownername", "homeowner", "contact", "contactname"],
  address: ["address", "fulladdress", "propertyaddress", "location", "siteaddress", "mailingaddress"],
  street: ["street", "streetaddress", "address1", "addressline1", "line1"],
  city: ["city", "town"],
  state: ["state", "st", "province", "region"],
  zip: ["zip", "zipcode", "postal", "postalcode", "postcode"],
  type: ["type", "propertytype", "category"],
  status: ["status", "stage", "leadstatus"],
  value: ["value", "amount", "estvalue", "estimatedvalue", "price", "dealvalue", "jobvalue"],
};
const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Column index per field, guessed from header names. -1 = not mapped. */
export type Mapping = Record<ImportField, number>;
export function guessMapping(header: string[]): Mapping {
  const m = Object.fromEntries(IMPORT_FIELDS.map((f) => [f.key, -1])) as Mapping;
  const used = new Set<number>();
  for (const f of IMPORT_FIELDS) {
    const idx = header.findIndex((h, i) => !used.has(i) && ALIASES[f.key].includes(norm(h)));
    if (idx >= 0) { m[f.key] = idx; used.add(idx); }
  }
  return m;
}

const STATUS: Record<string, LeadStatus> = { new: "New", open: "New", contacted: "Contacted", inspection: "Inspection", inspected: "Inspection", proposal: "Proposal", quoted: "Proposal", won: "Won", sold: "Won", closed: "Won", lost: "Lost", dead: "Lost" };
export function mapStatus(raw: string): LeadStatus | null { return STATUS[norm(raw)] ?? null; }
export function mapType(raw: string): PropertyType | null {
  const n = norm(raw);
  if (["residential", "residence", "home", "house", "singlefamily", "sfr", "condo", "townhouse", "townhome"].includes(n)) return "Residential";
  if (["commercial", "business", "retail", "office", "industrial", "multifamily"].includes(n)) return "Commercial";
  return null;
}
export function parseValue(raw: string): number | null {
  const t = raw.trim(); if (!t) return 0;
  const n = Number(t.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

export const normalizeAddressKey = (a: string) => a.toLowerCase().replace(/[^a-z0-9]/g, "");
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "src";
/** Stable CRM record id for a source + external id; the same file uploaded again yields the same id. */
export function importedLeadId(source: string, externalId: string) { return `IMP-${slug(source)}-${slug(externalId)}`; }

export type RowState = "ready" | "duplicate" | "invalid";
export interface PreviewRow { line: number; state: RowState; reasons: string[]; notes: string[]; lead?: Lead }

export function buildPreview(grid: string[][], mapping: Mapping, opts: { source: string; existing: Lead[]; rep: string; batch: string; today: string; headerLine?: number }): PreviewRow[] {
  const headerLine = opts.headerLine ?? 1;
  const byId = new Set(opts.existing.map((l) => l.id));
  const byExt = new Set(opts.existing.filter((l) => l.externalId).map((l) => `${(l.importSource ?? l.source).toLowerCase()}|${l.externalId!.toLowerCase()}`));
  const byAddrName = new Set(opts.existing.map((l) => `${normalizeAddressKey(l.address)}|${l.name.trim().toLowerCase()}`));
  const seen = new Set<string>();
  const cell = (r: string[], f: ImportField) => (mapping[f] >= 0 ? (r[mapping[f]] ?? "").trim() : "");
  return grid.slice(1).map((r, i) => {
    const line = headerLine + 1 + i;
    const reasons: string[] = [], notes: string[] = [];
    const name = cell(r, "name"), externalId = cell(r, "externalId");
    let address = cell(r, "address");
    const parts = address ? splitAddress(address) : { street: cell(r, "street"), city: cell(r, "city"), state: normalizeState(cell(r, "state")), zip: cell(r, "zip") };
    if (!address) address = composeAddress(parts);
    if (!name) reasons.push("Name is empty");
    if (!address) reasons.push("Address is empty");
    const rawStatus = cell(r, "status"), rawType = cell(r, "type"), rawValue = cell(r, "value");
    const status = rawStatus ? mapStatus(rawStatus) : "New";
    if (!status) notes.push(`Status “${rawStatus}” isn't a CRM status — saved as New`);
    const ptype = rawType ? mapType(rawType) : null;
    if (rawType && !ptype) notes.push(`Type “${rawType}” isn't Residential/Commercial — left unset`);
    const value = parseValue(rawValue);
    if (value === null) notes.push(`Value “${rawValue}” isn't a number — saved as 0`);
    if (reasons.length) return { line, state: "invalid" as const, reasons, notes };
    const extKey = externalId ? `${opts.source.toLowerCase()}|${externalId.toLowerCase()}` : "";
    const id = externalId ? importedLeadId(opts.source, externalId) : `IMP-${slug(opts.source)}-${normalizeAddressKey(address).slice(0, 30)}-${slug(name).slice(0, 12)}`;
    const anKey = `${normalizeAddressKey(address)}|${name.toLowerCase()}`;
    const dupKey = extKey || anKey;
    if (seen.has(dupKey)) return { line, state: "duplicate" as const, reasons: ["Repeated earlier in this file"], notes };
    seen.add(dupKey);
    if ((extKey && byExt.has(extKey)) || byId.has(id)) return { line, state: "duplicate" as const, reasons: [`Already in CRM (${opts.source} ID ${externalId || "match"}) — existing record left unchanged`], notes };
    if (byAddrName.has(anKey)) return { line, state: "duplicate" as const, reasons: ["Same name and address already in CRM — existing record left unchanged"], notes };
    const lead: Lead = {
      id, name, address, ...(parts.city ? { city: parts.city } : {}), ...(parts.state ? { state: parts.state } : {}), ...(parts.zip ? { zip: parts.zip } : {}),
      ...(ptype ? { propertyType: ptype } : {}), source: opts.source, status: status ?? "New", value: value ?? 0,
      rep: opts.rep, created: opts.today, ...(externalId ? { externalId } : {}), importSource: opts.source, importBatch: opts.batch,
      importRaw: { type: rawType, status: rawStatus, value: rawValue },
    };
    return { line, state: "ready" as const, reasons, notes, lead };
  });
}

export function summarize(rows: PreviewRow[]) {
  return { total: rows.length, ready: rows.filter((r) => r.state === "ready").length, duplicate: rows.filter((r) => r.state === "duplicate").length, invalid: rows.filter((r) => r.state === "invalid").length, mappedWithNotes: rows.filter((r) => r.state === "ready" && r.notes.length).length };
}

/** Only rooftop/street-level matches become pins; city-level fallbacks need review rather than a guessed pin. */
export function geocodeOutcome(g: { lat: number; lng: number; precision: string } | null): NonNullable<Lead["geocode"]> & { lat?: number; lng?: number } {
  const checkedAt = new Date().toISOString();
  if (!g) return { status: "needs_review", reason: "Address not found by the address lookup — check spelling, city, state and ZIP", checkedAt };
  if (g.precision !== "address") return { status: "needs_review", reason: "Only the city could be found, not the house — correct the street address", checkedAt };
  return { status: "matched", precision: "address", checkedAt, lat: g.lat, lng: g.lng };
}
