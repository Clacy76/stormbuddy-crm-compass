import { describe, expect, it } from "vitest";
import { allowedTools, needsConfirmation, routeIntent, skillPrompt, STORMY_SKILLS } from "./stormy-skills";
import { defaultScope, canSeePage, permsFor, type Role } from "./permissions";

const canFor = (role: Role) => (area: Parameters<typeof defaultScope>[1], action: Parameters<typeof defaultScope>[2]) => defaultScope(role, area, action) !== "none";

describe("Stormy routing", () => {
  it("routes common requests to the right skill", () => {
    expect(routeIntent("Has 12 Oak St been hit by hail?")?.id).toBe("storm");
    expect(routeIntent("Write a proposal for 5 Elm")?.id).toBe("proposals");
    expect(routeIntent("Create an estimate for 5 Elm")?.id).toBe("estimates");
    expect(routeIntent("Book an inspection Friday")?.id).toBe("appointments");
    expect(routeIntent("How many sales this month?")?.id).toBe("reports");
    expect(routeIntent("Draft an Instagram caption")?.id).toBe("social");
  });
  it("estimate requests never expose proposal creation as the estimate action", () => {
    const estimate = STORMY_SKILLS.find((skill) => skill.id === "estimates")!;
    const proposal = STORMY_SKILLS.find((skill) => skill.id === "proposals")!;
    expect(estimate.tools).toEqual(["findLead", "openEstimate"]);
    expect(estimate.tools).not.toContain("createProposal");
    expect(proposal.keywords).not.toContain("estimate");
  });
  it("sends Macy and Maisie supplement requests to Macy", () => {
    expect(routeIntent("Ask Maisie about the Smith supplement")?.id).toBe("supplements");
    expect(routeIntent("send this to macy")?.id).toBe("supplements");
  });
  it("returns null when nothing matches", () => { expect(routeIntent("banana")).toBeNull(); });
  it('routes coordinated storm response to safe read-only planner', () => expect(routeIntent('Prepare my First on the Door storm response')?.id).toBe('storm_response'));
});

describe("Stormy authorization", () => {
  it("owners get every working tool", () => {
    const t = allowedTools(canFor("owner"));
    for (const n of ["addLead", "createProposal", "addAppointment", "addJob", "handoffToMacy", "businessReport", "jobSummaries", "rescheduleAppointment"]) expect(t.has(n)).toBe(true);
  });
  it("crews cannot add leads, write proposals or run reports", () => {
    const t = allowedTools(canFor("crew"));
    expect(t.has("addLead")).toBe(false);
    expect(t.has("createProposal")).toBe(false);
    expect(t.has("companyReport")).toBe(false);
    expect(t.has("checkHail")).toBe(true);
  });
  it("sales reps cannot create jobs", () => { expect(allowedTools(canFor("sales")).has("addJob")).toBe(false); });
  it("offers no Stormy crew/vendor mutation or payment tool to any role", () => {
    const tools = STORMY_SKILLS.flatMap((skill) => skill.tools);
    for (const forbidden of ["addVendor", "editVendor", "deleteVendor", "approveVendor", "assignCrew", "addCrew", "editCrew", "saveVendorPayment"]) expect(tools).not.toContain(forbidden);
    expect(STORMY_SKILLS.find((skill) => skill.id === "operations")?.limits).toContain("Only the company owner");
  });
  it('contractor response planner is excluded for crews', () => { expect(allowedTools(canFor('crew')).has('stormResponsePlan')).toBe(false); expect(allowedTools(canFor('owner')).has('stormResponsePlan')).toBe(true); });
  it("the prompt marks skills the user lacks as not available", () => {
    expect(skillPrompt(allowedTools(canFor("crew")))).toMatch(/Proposals \[NOT AVAILABLE/);
  });
});

describe("Stormy confirmation rules", () => {
  it("outbound, orders, spending, approvals and supplement submission need a person", () => {
    for (const k of ["outbound_message", "order", "spending", "approval", "supplement_submit", "adjuster_correspondence", "irreversible"]) expect(needsConfirmation(k)).toBe(true);
    expect(needsConfirmation("open_page")).toBe(false);
  });
  it("no Stormy tool sends, orders, pays or submits", () => {
    const tools = STORMY_SKILLS.flatMap((s) => s.tools);
    for (const bad of ["sendEmail", "sendSms", "placeOrder", "submitSupplement", "charge", "postSocial"]) expect(tools).not.toContain(bad);
  });
  it("Macy hand-off keeps submission and adjuster contact with a person", () => {
    const m = STORMY_SKILLS.find((s) => s.id === "supplements")!;
    expect(m.needsPerson).toEqual(expect.arrayContaining(["supplement_submit", "adjuster_correspondence"]));
  });
  it("planned skills expose no tools", () => {
    for (const s of STORMY_SKILLS.filter((x) => x.status === "planned")) expect(s.tools).toEqual([]);
  });
});

describe("navigation regression", () => {
  it("Stormy and Macy pages stay reachable for owners", () => {
    expect(canSeePage("/dashboard/stormy", permsFor("owner", []))).toBe(true);
    expect(canSeePage("/dashboard/supplements", permsFor("owner", []))).toBe(true);
  });
});
describe("Macy via Stormy", () => {
  it("starting Macy is a confirmed write needing job edit; status is read-only", async () => {
    const { STORMY_SKILLS, WRITE_TOOLS } = await import("./stormy-skills");
    const s = STORMY_SKILLS.find((x) => x.id === "supplements")!;
    expect(WRITE_TOOLS.has("startMacyAnalysis")).toBe(true);
    expect(WRITE_TOOLS.has("macyStatus")).toBe(false);
    expect(s.toolPerm?.["startMacyAnalysis"]).toEqual({ area: "jobs", action: "edit" });
    expect(s.needsPerson).toEqual(expect.arrayContaining(["supplement_submit", "adjuster_correspondence", "spending"]));
  });
});
