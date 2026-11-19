import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { readWorkbookGrid } from "./lead-workbook";
import { buildPreview, findHeaderRow, guessMapping } from "./lead-csv-import";
import type { Lead } from "./demo-data";

// Synthetic Century 21–style report: metadata rows, header on Excel row 4. No real people.
const HEADER = ["agent office", "agent name", "agent email", "close date", "address", "city", "state", "zip", "suiteAptNumber", "property type", "buyer full", "buyer first", "buyer last", "buyer email", "buyer phone"];
function legacyXls(rows: unknown[][], bookType: "xls" | "biff8" | "xlsx" = "biff8") {
  const ws = XLSX.utils.aoa_to_sheet([["Closed Buyer Report"], ["Generated 2026-11-01"], [], HEADER, ...rows], { cellDates: true });
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Report");
  return XLSX.write(wb, { type: "array", bookType }) as ArrayBuffer;
}
const ROWS = [
  ["Test Office", "Agent Alpha", "agent@example.test", new Date(2026, 0, 5), "12 Fake St", "Testville", "MA", 1234, "Apt 2", "Single Family", "Jane Q Sample", "Jane", "Sample", "jane@example.test", "555-0100"],
  ["Test Office", "Agent Alpha", "agent@example.test", new Date(2026, 1, 9), "12 Fake St", "Testville", "MA", 1234, "Apt 3", "Condo", "", "Bob", "Mock", "", ""],
];
const base = { source: "Century 21", rep: "Rep", batch: "b1", today: "2026-11-19" };
function previewOf(buf: ArrayBuffer, existing: Lead[] = []) {
  const { rows } = readWorkbookGrid(buf);
  const h = findHeaderRow(rows);
  const grid = rows.slice(h);
  return { h, mapping: guessMapping(grid[0]!), p: buildPreview(grid, guessMapping(grid[0]!), { ...base, existing, headerLine: h + 1 }) };
}

describe("Century 21 legacy workbook import", () => {
  it("reads a legacy BIFF .xls and finds the header on Excel row 4", () => {
    const buf = legacyXls(ROWS);
    expect(new Uint8Array(buf).slice(0, 4)).toEqual(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])); // OLE container
    const { h, p } = previewOf(buf);
    expect(h + 1).toBe(4);
    expect(p[0]!.line).toBe(5);
  });
  it("maps buyer fields, unit, ZIP and close date; never uses agent contact", () => {
    const { mapping, p } = previewOf(legacyXls(ROWS));
    expect(mapping.email).toBe(HEADER.indexOf("buyer email"));
    expect(mapping.name).toBe(HEADER.indexOf("buyer full"));
    expect(p[0]!.lead).toMatchObject({ name: "Jane Q Sample", address: "12 Fake St, Testville MA 01234", zip: "01234", unit: "Apt 2", email: "jane@example.test", phone: "555-0100", closeDate: "2026-01-05", propertyType: "Residential" });
    expect(p[1]!.lead).toMatchObject({ name: "Bob Mock", unit: "Apt 3" });
    expect(p[1]!.lead!.email).toBeUndefined();
    expect(JSON.stringify(p)).not.toContain("agent@example.test");
  });
  it("dedupes on buyer + address + unit: different units are separate, re-upload is all duplicates", () => {
    const first = previewOf(legacyXls(ROWS)).p;
    expect(first.map((r) => r.state)).toEqual(["ready", "ready"]);
    const again = previewOf(legacyXls(ROWS), first.map((r) => r.lead!)).p;
    expect(again.map((r) => r.state)).toEqual(["duplicate", "duplicate"]);
  });
  it("maps Century 21 property types: Single Family Detached is Residential, Vacant Land stays unset", async () => {
    const { mapType } = await import("./lead-csv-import");
    expect(mapType("Single Family Detached")).toBe("Residential");
    expect(mapType("Vacant Land")).toBeNull();
  });
  it("reads .xlsx with the same parser", () => {
    expect(previewOf(legacyXls(ROWS, "xlsx")).p[0]!.lead!.zip).toBe("01234");
  });
});
