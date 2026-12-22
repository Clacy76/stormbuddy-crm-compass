import { describe, expect, it } from "vitest";
import { parseCsv, buildPreview, guessMapping, summarize } from "./lead-csv-import";
import { preferredCompanyId } from "./internal-demo";
import { dashboardNavigationFor } from "./dashboard-navigation";
import { permsFor } from "./permissions";
import {
  INTERNAL_SALES_PAGES, SALES_STAGES, buildProspectPreview, canEmailProspect, filterProspects, findProspectHeaderRow, guessProspectMapping,
  internalSalesWorkspace, isInternalSales, prospectRecord, recordEmailOutcome, salesStageOf, statusForSalesStage, type Prospect,
} from "./sales-prospects";

// Synthetic rows only: invented companies, reserved example domains, no real people.
const APOLLO = [
  "First Name,Last Name,Title,Company,Email,Company Phone,Website,Company City,Company State,Company Country,Industry,Apollo Contact Id,Apollo Account Id",
  "Pat,Example,Owner,Fixture Roofing Co,pat@fixture-roofing.example,555-0100,https://www.fixture-roofing.example/,Testville,Texas,United States,Roofing,c-001,a-001",
  "Sam,Sample,Estimator,Fixture Roofing Co,sam@fixture-roofing.example,555-0100,fixture-roofing.example,Testville,TX,United States,Roofing,c-002,a-001",
  "Pat,Example,Owner,Fixture Roofing Co,pat@fixture-roofing.example,555-0100,fixture-roofing.example,Testville,TX,United States,Roofing,c-001,a-001",
  ",,,Mock Supply House,,555-0199,mock-supply.example,Mocktown,OK,United States,Building Materials Distribution,,a-002",
  "No,Company,Buyer,,nobody@none.example,,,,,,,c-009,",
].join("\r\n");
const base = { source: "Apollo", rep: "Rep", batch: "b1", today: "2026-12-22" };
const preview = (existing: Prospect[] = []) => { const { rows } = parseCsv(APOLLO); return buildProspectPreview(rows, guessProspectMapping(rows[0]!), { ...base, existing }); };

describe("internal sales workspace access", () => {
  const contractor = { companyId: "c-roof", kind: "contractor", name: "Storm Buddy Internal Sales" };
  const internal = { companyId: "c-int", kind: "internal_sales", name: "Anything" };
  it("is resolved only from a membership row with the server-set type, never from a company name", () => {
    expect(internalSalesWorkspace([contractor])).toBeNull();
    expect(internalSalesWorkspace([])).toBeNull();
    expect(internalSalesWorkspace([contractor, internal])?.companyId).toBe("c-int");
    expect(isInternalSales(undefined)).toBe(false);
    expect(isInternalSales("contractor")).toBe(false);
  });
  it("never becomes anyone's default company and never overrides a saved choice", () => {
    expect(preferredCompanyId("u1", [internal, contractor], null)).toBe("c-roof");
    expect(preferredCompanyId("u1", [internal, contractor], "c-roof")).toBe("c-roof");
    expect(preferredCompanyId("u1", [internal, contractor], "c-int")).toBe("c-int");
    // A saved id for a workspace the user is not a member of is ignored.
    expect(preferredCompanyId("u1", [contractor], "c-int")).toBe("c-roof");
  });
  it("keeps the contractor menu unchanged and trims the internal menu to sales pages", () => {
    const perms = permsFor("owner", []);
    const normal = dashboardNavigationFor("owner", perms);
    expect(dashboardNavigationFor("owner", perms, "contractor").all.map((i) => `${i.to}|${i.label}`)).toEqual(normal.all.map((i) => `${i.to}|${i.label}`));
    expect(normal.all.find((i) => i.to === "/dashboard/leads")?.label).toBe("Leads");
    const sales = dashboardNavigationFor("owner", perms, "internal_sales").all;
    expect(sales.find((i) => i.to === "/dashboard/leads")?.label).toBe("Business Prospects");
    expect(sales.every((i) => INTERNAL_SALES_PAGES.includes(i.to))).toBe(true);
    for (const path of ["/dashboard/measurements", "/dashboard/harborshield", "/dashboard/jobs", "/dashboard/proposals", "/dashboard/storm", "/dashboard/first-on-the-door"]) expect(sales.some((i) => i.to === path)).toBe(false);
  });
});

describe("business prospect stages", () => {
  it("offers the seven sales stages and stores a compatible lead status", () => {
    expect([...SALES_STAGES]).toEqual(["New", "Contacted", "Follow-up", "Demo", "Trial", "Won", "Lost"]);
    expect(SALES_STAGES.map(statusForSalesStage)).toEqual(["New", "Contacted", "Contacted", "Inspection", "Proposal", "Won", "Lost"]);
  });
  it("renders sales wording even for a record that only has a roofing status", () => {
    expect(salesStageOf({ status: "Inspection" })).toBe("Demo");
    expect(salesStageOf({ status: "Proposal" })).toBe("Trial");
    expect(salesStageOf({ status: "Contacted", salesStage: "Follow-up" })).toBe("Follow-up");
  });
});

describe("business prospect records", () => {
  it("needs no street address and never carries coordinates, map lookup, property type or roofing value", () => {
    const p = prospectRecord({ company: " Fixture Roofing Co ", city: "Testville", state: "Texas", website: "https://www.Fixture-Roofing.example/", category: "Roofing" }, { id: "P-1", rep: "Rep", today: "2026-12-22" });
    expect(p).toMatchObject({ name: "Fixture Roofing Co", address: "Testville, TX", website: "fixture-roofing.example", companyCategory: "Roofing contractor", status: "New", salesStage: "New", value: 0 });
    for (const key of ["lat", "lng", "geocode", "propertyType", "marker"]) expect(key in p).toBe(false);
    expect(prospectRecord({ company: "Bare Co" }, { id: "P-2", rep: "Rep", today: "2026-12-22" }).address).toBe("");
  });
  it("filters saved prospects by area, name, category, stage and email status without any lookup", () => {
    const rows = preview().flatMap((r) => (r.lead ? [r.lead as Prospect] : []));
    expect(filterProspects(rows, { area: "mocktown" }).map((r) => r.name)).toEqual(["Mock Supply House"]);
    expect(filterProspects(rows, { q: "fixture", category: "Roofing contractor" })).toHaveLength(2);
    expect(filterProspects(rows, { category: "Supplier / distributor" })).toHaveLength(1);
    expect(filterProspects(rows, { stage: "Demo" })).toHaveLength(0);
    expect(filterProspects([{ ...rows[0]!, emailStatus: "bounced" }, rows[1]!], { email: "bounced" })).toHaveLength(1);
  });
});

describe("Apollo list import", () => {
  it("maps Apollo headers, preferring the contact id and company columns", () => {
    const { rows } = parseCsv(APOLLO);
    expect(findProspectHeaderRow(rows)).toBe(0);
    expect(guessProspectMapping(rows[0]!)).toMatchObject({ firstName: 0, lastName: 1, title: 2, company: 3, email: 4, phone: 5, website: 6, city: 7, state: 8, country: 9, category: 10, externalId: 11, street: -1, zip: -1 });
  });
  it("imports rows with no address, skips repeats, and rejects rows without a company", () => {
    const p = preview();
    expect(p.map((r) => r.state)).toEqual(["ready", "ready", "duplicate", "ready", "invalid"]);
    expect(p[0]!.lead).toMatchObject({ id: "PRO-apollo-c-001", name: "Fixture Roofing Co", contactName: "Pat Example", contactTitle: "Owner", email: "pat@fixture-roofing.example", address: "Testville, TX", externalId: "c-001", importSource: "Apollo", source: "Apollo" });
    expect(p[3]!.lead).toMatchObject({ name: "Mock Supply House", companyCategory: "Supplier / distributor" });
    expect(p[3]!.lead!.contactName).toBeUndefined();
    expect(p[3]!.lead!.phone).toBe("555-0199");
    expect(p[4]!.reasons).toEqual(["Company name is empty"]);
    for (const r of p) if (r.lead) for (const key of ["lat", "lng", "geocode"]) expect(key in r.lead).toBe(false);
    expect(summarize(p)).toMatchObject({ ready: 3, duplicate: 1, invalid: 1 });
  });
  it("skips everything already saved on a second upload and never overwrites", () => {
    const first = preview().flatMap((r) => (r.lead ? [r.lead as Prospect] : []));
    const again = preview(first);
    expect(again.filter((r) => r.state === "ready")).toHaveLength(0);
    expect(again.filter((r) => r.state === "duplicate")).toHaveLength(4);
  });
  it("handles a list far larger than 100 rows", () => {
    const grid = [["Company", "Email"], ...Array.from({ length: 1500 }, (_, i) => [`Fixture Co ${i}`, `owner${i}@fixture-${i}.example`])];
    expect(buildProspectPreview(grid, guessProspectMapping(grid[0]!), { ...base, existing: [] }).filter((r) => r.state === "ready")).toHaveLength(1500);
  });
  it("leaves the normal roofing lead import unchanged: an address is still required", () => {
    const { rows } = parseCsv(APOLLO);
    const normal = buildPreview(rows, guessMapping(rows[0]!), { source: "Century 21", rep: "Rep", batch: "b1", today: "2026-12-22", existing: [] });
    expect(normal.every((r) => r.state === "invalid" && r.reasons.includes("Address is empty"))).toBe(true);
    const grid = [["Name", "Address"], ["Jane Fixture", "12 Fake St, Testville, TX 75000"]];
    const lead = buildPreview(grid, guessMapping(grid[0]!), { source: "Century 21", rep: "Rep", batch: "b1", today: "2026-12-22", existing: [] })[0]!.lead!;
    expect(lead).toMatchObject({ id: expect.stringMatching(/^IMP-/), address: "12 Fake St, Testville, TX 75000" });
    expect("salesStage" in lead).toBe(false);
  });
});

describe("email outcomes use the existing note log", () => {
  const p = prospectRecord({ company: "Fixture Roofing Co", email: "pat@fixture-roofing.example", campaign: "Dec test" }, { id: "P-1", rep: "Rep", today: "2026-12-22" });
  it("records an outcome as a note and moves New to Contacted on Sent", () => {
    const next = recordEmailOutcome({ ...p, notes: "Old note" }, "Sent", "intro", "2026-12-22T10:00:00.000Z");
    expect(next.noteLog).toEqual([{ at: "", text: "Old note" }, { at: "2026-12-22T10:00:00.000Z", text: "Email outcome: Sent · campaign “Dec test” — intro" }]);
    expect(salesStageOf(next)).toBe("Contacted");
    expect(next.emailStatus).toBeUndefined();
  });
  it("marks bounces and opt-outs so the prospect can no longer be emailed", () => {
    expect(canEmailProspect(p)).toBe(true);
    const bounced = recordEmailOutcome(p, "Bounced", "", "2026-12-22T10:00:00.000Z");
    expect(bounced.emailStatus).toBe("bounced");
    expect(canEmailProspect(bounced)).toBe(false);
    expect(canEmailProspect(recordEmailOutcome(p, "Opted out", "", "2026-12-22T10:00:00.000Z"))).toBe(false);
    expect(recordEmailOutcome(bounced, "No response", "", "2026-12-22T11:00:00.000Z").emailStatus).toBe("bounced");
  });
});
