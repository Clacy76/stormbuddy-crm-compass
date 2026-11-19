import { describe, expect, it } from "vitest";
import { buildPreview, combineImportSources, geocodeOutcome, guessMapping, importedLeadId, isImportFileName, parseCsv, summarize } from "./lead-csv-import";
import type { Lead } from "./demo-data";

// Synthetic rows only — no real customer data.
const SAMPLE = '\uFEFFID,Name,Address,Type,Status,Value\r\n101,"Doe, Jane","12 Fake St, Testville, TX 75000",Residential,New,"$1,250"\r\n102,Acme Test Co,"9 Sample Rd, Mocktown, OK 73000",Commercial,Sold,8000\r\n103,No Addr,,Residential,Weird,abc\r\n';
const base = { source: "Century 21", rep: "Rep", batch: "b1", today: "2026-11-19" };

describe("lead CSV import", () => {
  it("parses BOM, CRLF and quoted cells with commas", () => {
    const { rows, error } = parseCsv(SAMPLE);
    expect(error).toBeUndefined();
    expect(rows).toHaveLength(4);
    expect(rows[0]![0]).toBe("ID");
    expect(rows[1]).toEqual(["101", "Doe, Jane", "12 Fake St, Testville, TX 75000", "Residential", "New", "$1,250"]);
  });
  it("handles escaped quotes and embedded newlines; reports unclosed quotes", () => {
    expect(parseCsv('a,b\n"x ""y""","line1\nline2"').rows[1]).toEqual(['x "y"', "line1\nline2"]);
    expect(parseCsv('a\n"open').error).toBeTruthy();
  });
  it("maps aliases and split address columns", () => {
    const m = guessMapping(["Customer ID", "Client Name", "Street Address", "City", "ST", "Postal Code", "Stage", "Amount"]);
    expect(m).toMatchObject({ externalId: 0, name: 1, street: 2, city: 3, state: 4, zip: 5, status: 6, value: 7, address: -1 });
    const grid = [["Customer ID", "Client Name", "Street Address", "City", "ST", "Postal Code"], ["7", "Sam", "1 Elm St", "Plano", "Texas", "75024"]];
    expect(buildPreview(grid, guessMapping(grid[0]!), { ...base, existing: [] })[0]!.lead!.address).toBe("1 Elm St, Plano TX 75024");
  });
  it("maps Type/Status/Value only into compatible fields and flags the rest", () => {
    const { rows } = parseCsv(SAMPLE);
    const p = buildPreview(rows, guessMapping(rows[0]!), { ...base, existing: [] });
    expect(p[0]!.lead).toMatchObject({ status: "New", propertyType: "Residential", value: 1250, externalId: "101", importSource: "Century 21", source: "Century 21" });
    expect(p[1]!.lead).toMatchObject({ status: "Won", propertyType: "Commercial", value: 8000 });
    expect(p[2]!.state).toBe("invalid");
    expect(p[2]!.reasons).toContain("Address is empty");
    expect(summarize(p)).toMatchObject({ total: 3, ready: 2, invalid: 1 });
  });
  it("re-upload of the same source IDs is all duplicates and never overwrites", () => {
    const { rows } = parseCsv(SAMPLE);
    const first = buildPreview(rows, guessMapping(rows[0]!), { ...base, existing: [] });
    const existing = first.flatMap((r) => (r.lead ? [{ ...r.lead, status: "Contacted" } as Lead] : []));
    const again = buildPreview(rows, guessMapping(rows[0]!), { ...base, existing });
    expect(summarize(again)).toMatchObject({ ready: 0, duplicate: 2 });
    expect(again[0]!.lead).toBeUndefined();
  });
  it("scopes external IDs to source", () => {
    expect(importedLeadId("Century 21", "101")).not.toBe(importedLeadId("Other List", "101"));
    const { rows } = parseCsv(SAMPLE);
    const existing = buildPreview(rows, guessMapping(rows[0]!), { ...base, existing: [] }).flatMap((r) => (r.lead ? [r.lead] : []));
    expect(summarize(buildPreview(rows, guessMapping(rows[0]!), { ...base, source: "Other List", existing }))).toMatchObject({ duplicate: 2, ready: 0 }); // same name+address still blocked
  });
  it("flags duplicates repeated in the same file", () => {
    const grid = [["ID", "Name", "Address"], ["1", "A", "1 X St, Y, TX"], ["1", "A", "1 X St, Y, TX"]];
    expect(buildPreview(grid, guessMapping(grid[0]!), { ...base, existing: [] }).map((r) => r.state)).toEqual(["ready", "duplicate"]);
  });
  it("only street-level geocodes become pins", () => {
    expect(geocodeOutcome({ lat: 33, lng: -96, precision: "address" })).toMatchObject({ status: "matched", lat: 33 });
    expect(geocodeOutcome({ lat: 33, lng: -96, precision: "city" })).toMatchObject({ status: "needs_review" });
    expect(geocodeOutcome({ lat: 33, lng: -96, precision: "city" }).lat).toBeUndefined();
    expect(geocodeOutcome(null).status).toBe("needs_review");
  });
  it("accepts only csv/xls/xlsx file names", () => {
    expect(["list.csv", "Buyers_Closed_05-02-26.xls", "x.XLSX"].every(isImportFileName)).toBe(true);
    expect(isImportFileName("notes.txt")).toBe(false);
    expect(isImportFileName("sheet")).toBe(false);
  });
  it("merges dropped files with matching columns and keeps each file's own row numbers", () => {
    const a = { name: "a.xls", headerLine: 1, rows: [["ID", "Name", "Address"], ["1", "A", "1 X St, Y, TX"], [" ", " ", " "], ["2", "B", "2 Y St, Y, TX"]] };
    const b = { name: "b.xls", headerLine: 4, rows: [["ID", "Name", "Address"], ["3", "C", "3 Z St, Y, TX"]] };
    const c = { name: "c.xls", headerLine: 1, rows: [["Name", "Address"], ["D", "4 W St, Y, TX"]] };
    const merged = combineImportSources([a, b, c]);
    expect(merged.names).toEqual(["a.xls", "b.xls"]);
    expect(merged.grid).toHaveLength(4); // header + 3 data rows; the blank row is dropped
    expect(merged.lines).toEqual([2, 4, 5]); // blank row keeps b.xls on its own row 5
    expect(merged.headerLine).toBe(1);
    expect(merged.skipped).toEqual([{ name: "c.xls", reason: "Different column layout — import it on its own" }]);
    const p = buildPreview(merged.grid, guessMapping(merged.grid[0]!), { ...base, existing: [], headerLine: merged.headerLine, lines: merged.lines });
    expect(p.map((r) => r.line)).toEqual([2, 4, 5]);
    expect(p.map((r) => r.state)).toEqual(["ready", "ready", "ready"]);
  });
  it("flags a buyer repeated across two dropped files as one duplicate", () => {
    const a = { name: "a.xls", headerLine: 1, rows: [["ID", "Name", "Address"], ["1", "A", "1 X St, Y, TX"]] };
    const b = { name: "b.xls", headerLine: 1, rows: [["ID", "Name", "Address"], ["1", "A", "1 X St, Y, TX"]] };
    const merged = combineImportSources([a, b]);
    const p = buildPreview(merged.grid, guessMapping(merged.grid[0]!), { ...base, existing: [], headerLine: merged.headerLine, lines: merged.lines });
    expect(p.map((r) => r.state)).toEqual(["ready", "duplicate"]);
    expect(p[1]!.reasons).toEqual(["Repeated earlier in this import"]);
    expect(summarize(p)).toMatchObject({ ready: 1, duplicate: 1 });
  });
  it("labels merged rows with their file and keeps the source cells for display", () => {
    const a = { name: "a.csv", headerLine: 1, rows: [["ID", "Name", "Address"], ["1", "A", "1 X St, Y, TX"], ["2", "B", "2 Y St, Y, TX"]] };
    const b = { name: "b.csv", headerLine: 1, rows: [["ID", "Name", "Address"], ["3", "C", "3 Z St, Y, TX"]] };
    const merged = combineImportSources([a, b]);
    expect(merged.labels).toEqual(["a.csv 2", "a.csv 3", "b.csv 2"]);
    const p = buildPreview(merged.grid, guessMapping(merged.grid[0]!), { ...base, existing: [], headerLine: merged.headerLine, lines: merged.lines, labels: merged.labels });
    expect(p.map((r) => r.label)).toEqual(["a.csv 2", "a.csv 3", "b.csv 2"]);
    expect(combineImportSources([a]).labels).toEqual(["2", "3"]);
  });
  it("flags the same buyer and address repeated across files even with different source IDs", () => {
    const a = { name: "a.csv", headerLine: 1, rows: [["ID", "Name", "Address"], ["9002", "Acme Test Co", "9 Sample Rd, Mocktown, OK 73000"]] };
    const b = { name: "b.csv", headerLine: 1, rows: [["ID", "Name", "Address"], ["9004", "Acme Test Co", "9 Sample Rd, Mocktown, OK 73000"]] };
    const merged = combineImportSources([a, b]);
    const p = buildPreview(merged.grid, guessMapping(merged.grid[0]!), { ...base, existing: [], headerLine: merged.headerLine, lines: merged.lines, labels: merged.labels });
    expect(p.map((r) => r.state)).toEqual(["ready", "duplicate"]);
    expect(p[1]!.reasons).toEqual(["Repeated earlier in this import"]);
    expect(summarize(p)).toMatchObject({ ready: 1, duplicate: 1 });
  });
  it("reports an error when no dropped file has data rows", () => {
    const merged = combineImportSources([{ name: "empty.csv", headerLine: 1, rows: [["ID", "Name", "Address"]] }]);
    expect(merged.grid).toEqual([]);
    expect(merged.error).toBeTruthy();
    expect(merged.skipped[0]!.name).toBe("empty.csv");
  });
});
