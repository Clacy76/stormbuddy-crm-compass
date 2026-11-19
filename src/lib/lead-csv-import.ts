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

export type ImportField = "externalId" | "name" | "address" | "street" | "city" | "state" | "zip" | "unit" | "firstName" | "lastName" | "phone" | "email" | "closeDate" | "type" | "status" | "value";
export const IMPORT_FIELDS: { key: ImportField; label: string }[] = [
  { key: "externalId", label: "External ID" }, { key: "name", label: "Name" }, { key: "address", label: "Full address" },
  { key: "street", label: "Street" }, { key: "city", label: "City" }, { key: "state", label: "State" }, { key: "zip", label: "ZIP / postal" }, { key: "unit", label: "Suite / apt" },
  { key: "firstName", label: "First name" }, { key: "lastName", label: "Last name" }, { key: "phone", label: "Phone" }, { key: "email", label: "Email" }, { key: "closeDate", label: "Close date" },
  { key: "type", label: "Property type" }, { key: "status", label: "Status" }, { key: "value", label: "Value" },
];
const ALIASES: Record<ImportField, string[]> = {
  externalId: ["id", "externalid", "leadid", "customerid", "recordid", "clientid", "mls", "mlsid", "listingid"],
  name: ["buyerfull", "buyerfullname", "buyername", "name", "fullname", "customer", "customername", "client", "clientname", "owner", "ownername", "homeowner", "contact", "contactname"],
  address: ["address", "fulladdress", "propertyaddress", "location", "siteaddress", "mailingaddress"],
  street: ["street", "streetaddress", "address1", "addressline1", "line1"],
  city: ["city", "town"],
  state: ["state", "st", "province", "region"],
  zip: ["zip", "zipcode", "postal", "postalcode", "postcode"],
  unit: ["suiteaptnumber", "unit", "apt", "aptnumber", "suite", "unitnumber", "address2", "addressline2"],
  firstName: ["buyerfirst", "buyerfirstname", "firstname", "first"],
  lastName: ["buyerlast", "buyerlastname", "lastname", "last"],
  phone: ["buyerphone", "phone", "phonenumber", "mobile", "cell", "customerphone"],
  email: ["buyeremail", "email", "emailaddress", "customeremail"],
  closeDate: ["closedate", "closingdate", "dateclosed", "solddate"],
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

/** Report exports put metadata above the real header (e.g. Excel row 4); pick the first of the top rows that looks like a header. */
export function findHeaderRow(grid: string[][]): number {
  for (let i = 0; i < Math.min(grid.length, 20); i++) {
    const m = guessMapping(grid[i]!);
    const hits = Object.values(m).filter((v) => v >= 0).length;
    if (hits >= 2 && (m.name >= 0 || m.firstName >= 0 || m.address >= 0 || m.street >= 0)) return i;
  }
  return 0;
}
/** US ZIPs stored as numbers lose leading zeros (01234 → 1234); restore them. */
export function normalizeZip(z: string) { const t = z.trim(); return /^\d{3,4}$/.test(t) ? t.padStart(5, "0") : /^\d{5}-?\d{0,4}$/.test(t) ? t : t; }

const STATUS: Record<string, LeadStatus> = { new: "New", open: "New", contacted: "Contacted", inspection: "Inspection", inspected: "Inspection", proposal: "Proposal", quoted: "Proposal", won: "Won", sold: "Won", closed: "Won", lost: "Lost", dead: "Lost" };
export function mapStatus(raw: string): LeadStatus | null { return STATUS[norm(raw)] ?? null; }
export function mapType(raw: string): PropertyType | null {
  const n = norm(raw);
  if (["residential", "residence", "home", "house", "singlefamily", "sfr", "condo", "townhouse", "townhome"].includes(n)) return "Residential";
  if (/^singlefamily|^sfr|^townho|^condo|^duplex|^mobilehome|^manufactured/.test(n)) return "Residential";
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
export interface PreviewRow { line: number; state: RowState; reasons: string[]; notes: string[]; label?: string; lead?: Lead }

export function buildPreview(grid: string[][], mapping: Mapping, opts: { source: string; existing: Lead[]; rep: string; batch: string; today: string; headerLine?: number; lines?: number[]; labels?: string[] }): PreviewRow[] {
  const headerLine = opts.headerLine ?? 1;
  const byId = new Set(opts.existing.map((l) => l.id));
  const byExt = new Set(opts.existing.filter((l) => l.externalId).map((l) => `${(l.importSource ?? l.source).toLowerCase()}|${l.externalId!.toLowerCase()}`));
  const byAddrName = new Set(opts.existing.map((l) => `${normalizeAddressKey(l.address)}|${normalizeAddressKey(l.unit ?? "")}|${l.name.trim().toLowerCase()}`));
  const seen = new Set<string>();
  const seenAddr = new Set<string>();
  const cell = (r: string[], f: ImportField) => (mapping[f] >= 0 ? (r[mapping[f]] ?? "").trim() : "");
  return grid.slice(1).map((r, i) => {
    const line = opts.lines?.[i] ?? headerLine + 1 + i;
    const label = opts.labels?.[i];
    const out = (state: RowState, reasons: string[], notes: string[], lead?: Lead): PreviewRow => ({ line, state, reasons, notes, ...(label ? { label } : {}), ...(lead ? { lead } : {}) });
    const reasons: string[] = [], notes: string[] = [];
    const name = cell(r, "name") || [cell(r, "firstName"), cell(r, "lastName")].filter(Boolean).join(" "), externalId = cell(r, "externalId");
    const unit = cell(r, "unit"), phone = cell(r, "phone"), email = cell(r, "email"), closeDate = cell(r, "closeDate");
    let address = cell(r, "address");
    // An "address" column next to separate city/state/zip columns is just the street line.
    const split = mapping.city >= 0 || mapping.state >= 0 || mapping.zip >= 0;
    const parts = address && !split ? splitAddress(address) : { street: cell(r, "street") || address, city: cell(r, "city"), state: normalizeState(cell(r, "state")), zip: normalizeZip(cell(r, "zip")) };
    if (split || !address) address = parts.street ? composeAddress(parts) : "";
    if (!name) reasons.push("Name is empty");
    if (!address) reasons.push("Address is empty");
    const rawStatus = cell(r, "status"), rawType = cell(r, "type"), rawValue = cell(r, "value");
    const status = rawStatus ? mapStatus(rawStatus) : "New";
    if (!status) notes.push(`Status “${rawStatus}” isn't a CRM status — saved as New`);
    const ptype = rawType ? mapType(rawType) : null;
    if (rawType && !ptype) notes.push(`Type “${rawType}” isn't Residential/Commercial — left unset`);
    const value = parseValue(rawValue);
    if (value === null) notes.push(`Value “${rawValue}” isn't a number — saved as 0`);
    if (reasons.length) return out("invalid", reasons, notes);
    const extKey = externalId ? `${opts.source.toLowerCase()}|${externalId.toLowerCase()}` : "";
    const unitKey = normalizeAddressKey(unit);
    const id = externalId ? importedLeadId(opts.source, externalId) : `IMP-${slug(opts.source)}-${normalizeAddressKey(address).slice(0, 30)}${unitKey ? `-u${unitKey.slice(0, 8)}` : ""}-${slug(name).slice(0, 12)}`;
    const anKey = `${normalizeAddressKey(address)}|${unitKey}|${name.trim().toLowerCase()}`;
    const dupKey = extKey || anKey;
    // A repeat is a repeat whether or not the two rows carry the same source ID.
    if (seen.has(dupKey) || seenAddr.has(anKey)) return out("duplicate", ["Repeated earlier in this import"], notes);
    seen.add(dupKey);
    seenAddr.add(anKey);
    if ((extKey && byExt.has(extKey)) || byId.has(id)) return out("duplicate", [`Already in CRM (${opts.source} ID ${externalId || "match"}) — existing record left unchanged`], notes);
    if (byAddrName.has(anKey)) return out("duplicate", ["Same buyer, address and unit already in CRM — existing record left unchanged"], notes);
    const lead: Lead = {
      id, name, address, ...(parts.city ? { city: parts.city } : {}), ...(parts.state ? { state: parts.state } : {}), ...(parts.zip ? { zip: parts.zip } : {}),
      ...(ptype ? { propertyType: ptype } : {}), source: opts.source, status: status ?? "New", value: value ?? 0,
      rep: opts.rep, created: opts.today, ...(unit ? { unit } : {}), ...(phone ? { phone } : {}), ...(email ? { email } : {}), ...(closeDate ? { closeDate } : {}), ...(externalId ? { externalId } : {}), importSource: opts.source, importBatch: opts.batch,
      importRaw: { type: rawType, status: rawStatus, value: rawValue },
    };
    return out("ready", reasons, notes, lead);
  });
}

export function summarize(rows: PreviewRow[]) {
  return { total: rows.length, ready: rows.filter((r) => r.state === "ready").length, duplicate: rows.filter((r) => r.state === "duplicate").length, invalid: rows.filter((r) => r.state === "invalid").length, mappedWithNotes: rows.filter((r) => r.state === "ready" && r.notes.length).length };
}

/** Files the importer accepts. Drag-and-drop has no accept attribute, so dropped names are checked here. */
export const IMPORT_EXTENSIONS = [".csv", ".xls", ".xlsx"];
export function isImportFileName(name: string) { return /\.(csv|xls|xlsx)$/i.test(name.trim()); }

export interface ImportSourcePart { name: string; rows: string[][]; headerLine: number }
export interface CombinedImport { grid: string[][]; lines: number[]; labels: string[]; names: string[]; headerLine: number; skipped: { name: string; reason: string }[]; error?: string }

/**
 * Merge several dropped or picked files into one preview when their columns line up.
 * Each part's rows start at its own header row and headerLine is that row's 1-based number,
 * so blank rows inside a report never shift another row's original line number.
 */
export function combineImportSources(parts: ImportSourcePart[]): CombinedImport {
  const skipped: { name: string; reason: string }[] = [];
  const usable: ImportSourcePart[] = [];
  for (const p of parts) {
    if (p.rows.length < 2) skipped.push({ name: p.name, reason: "No data rows under its header row" });
    else usable.push(p);
  }
  if (!usable.length) {
    const empty: CombinedImport = { grid: [], lines: [], labels: [], names: [], headerLine: 1, skipped };
    return parts.length ? { ...empty, error: "None of those files had data rows under a header row." } : empty;
  }
  const sig = (h: string[]) => h.map(norm).join("|");
  const first = usable[0]!;
  const accepted = usable.filter((p) => sig(p.rows[0]!) === sig(first.rows[0]!));
  for (const p of usable) if (!accepted.includes(p)) skipped.push({ name: p.name, reason: "Different column layout — import it on its own" });
  const grid = [first.rows[0]!];
  const lines: number[] = [];
  const files: string[] = [];
  for (const p of accepted) {
    p.rows.slice(1).forEach((r, i) => { if (r.some((v) => v.trim() !== "")) { grid.push(r); lines.push(p.headerLine + 1 + i); files.push(p.name); } });
  }
  // Row numbers repeat across files, so a merged preview names the file each row came from.
  const labels = lines.map((l, i) => (accepted.length === 1 ? String(l) : `${files[i]} ${l}`));
  return { grid, lines, labels, names: accepted.map((p) => p.name), headerLine: first.headerLine, skipped };
}

/** Only rooftop/street-level matches become pins; city-level fallbacks need review rather than a guessed pin. */
export function geocodeOutcome(g: { lat: number; lng: number; precision: string } | null): NonNullable<Lead["geocode"]> & { lat?: number; lng?: number } {
  const checkedAt = new Date().toISOString();
  if (!g) return { status: "needs_review", reason: "Address not found by the address lookup — check spelling, city, state and ZIP", checkedAt };
  if (g.precision !== "address") return { status: "needs_review", reason: "Only the city could be found, not the house — correct the street address", checkedAt };
  return { status: "matched", precision: "address", checkedAt, lat: g.lat, lng: g.lng };
}
