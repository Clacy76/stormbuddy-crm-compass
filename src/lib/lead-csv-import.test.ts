import { describe, expect, it } from "vitest";
import { buildPreview, geocodeOutcome, guessMapping, importedLeadId, parseCsv, summarize } from "./lead-csv-import";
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
});
