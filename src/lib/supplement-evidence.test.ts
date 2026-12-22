import { describe, expect, it } from "vitest";
import { buildSupplementEvidence, resolveSupplementRequest, stormyRunInput, supplementConfirmText, supplementTargets, selectedMeasurementText, type SupRow } from "./supplement-evidence";
import { macyRunContent } from "./macy-input";
import { routeIntent, STORMY_SKILLS, WRITE_TOOLS } from "./stormy-skills";

// Synthetic fixtures only: no real customer, address or claim.
const jobs = [
  { id: "J-9001", customer: "Fixture Alpha", address: "10 Sample Way, Testville TX" },
  { id: "J-9002", customer: "Fixture Beta", address: "22 Example Ct, Testville TX" },
];
const leads = [
  { id: "L-9001", name: "Fixture Alpha", address: "10 Sample Way, Testville TX 75000", city: "Testville", state: "TX" },
  { id: "L-9003", name: "Fixture Gamma", address: "22 Example Ct Unit B, Testville TX" },
];
const sup = (o: Partial<SupRow>): SupRow => ({ id: "s1", orderNo: "SUP-1", customer: "Fixture Alpha", address: "10 Sample Way", status: "Draft", jobRecId: "J-9001", items: 0, paid: false, ...o });
const measurement = { id: "m1", provider: "Fixture provider", created_at: "2026-12-01T10:00:00Z", status: "complete", building_match_status: "confirmed", sqft: 2345, squares: 23.45, squares_waste: 26.97, waste_pct: 15, pitch_degrees: 22.6, facets: 8, trace_edge_totals: { ridge: 40, valley: 0 } };
const evidence = (o: Partial<Parameters<typeof buildSupplementEvidence>[0]> = {}) => buildSupplementEvidence({
  sup: { carrier_estimate_text: "RFG 240 fixture line", notes: "", job_rec_id: "J-9001" }, lead: { id: "L-9001", name: "Fixture Alpha", city: "Testville", state: "TX" },
  measurements: [measurement], fieldUploads: [], photos: [{ id: "p1", name: "front.jpg", folder: "Damage" }, { id: "p2", name: "rear.jpg", folder: "Damage" }], ...o,
});

describe("finding the exact job and supplement", () => {
  it("treats a job and the lead at the same street as one target and looks up both ids", () => {
    const t = supplementTargets("fixture alpha", jobs, leads);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ primaryId: "J-9001", kind: "job" });
    expect(t[0]!.recIds.sort()).toEqual(["J-9001", "L-9001"]);
  });
  it("an exact id beats loose word matches", () => {
    expect(supplementTargets("J-9002", jobs, leads).map((x) => x.primaryId)).toEqual(["J-9002"]);
  });
  it("asks for a selection instead of guessing between two jobs", () => {
    const r = resolveSupplementRequest(supplementTargets("testville", jobs, leads), [sup({})]);
    expect(r.kind).toBe("ambiguous");
  });
  it("finds nothing for an empty or unknown request", () => {
    expect(supplementTargets("", jobs, leads)).toEqual([]);
    expect(resolveSupplementRequest(supplementTargets("nobody here", jobs, leads), [])).toEqual({ kind: "none" });
  });
  it("reopens the job's existing draft, including one started from its lead", () => {
    const t = supplementTargets("J-9001", jobs, leads);
    const r = resolveSupplementRequest(t, [sup({ jobRecId: "L-9001" }), sup({ id: "other", jobRecId: "J-9002" })]);
    expect(r).toMatchObject({ kind: "existing", canAnalyze: true, supplement: { id: "s1" } });
  });
  it("never offers analysis on a reviewed or paid report, only reopening it", () => {
    const r = resolveSupplementRequest(supplementTargets("J-9001", jobs, leads), [sup({ status: "Contractor Review", items: 6, paid: true })]);
    expect(r).toMatchObject({ kind: "existing", canAnalyze: false });
  });
  it("with no open supplement it asks for an explicit new draft and ignores closed ones", () => {
    const r = resolveSupplementRequest(supplementTargets("J-9001", jobs, leads), [sup({ status: "Closed" })]);
    expect(r).toMatchObject({ kind: "new", target: { primaryId: "J-9001" } });
  });
  it("two open supplements on one job need a selection", () => {
    const r = resolveSupplementRequest(supplementTargets("J-9001", jobs, leads), [sup({}), sup({ id: "s2", orderNo: "SUP-2" })]);
    expect(r.kind).toBe("ambiguous");
  });
  it("another company's supplement (not linked to this target) is never picked up", () => {
    const r = resolveSupplementRequest(supplementTargets("J-9001", jobs, leads), [sup({ id: "foreign", jobRecId: "J-OTHER-TENANT" })]);
    expect(r.kind).toBe("new");
  });
});

describe("saved evidence", () => {
  it("labels measurement source and limits, and treats photos as unexamined references", () => {
    const ev = evidence();
    const m = ev.items.find((i) => i.kind === "measurement")!;
    expect(m.source).toContain("Fixture provider");
    expect(m.text).toContain("23.45 squares");
    expect(m.text).toContain("Estimate from imagery");
    expect(m.text).not.toContain("valley");
    const p = ev.items.find((i) => i.kind === "photo")!;
    expect(p.sendable).toBe(false);
    expect(p.limitation).toContain("not examined");
    expect(p.text).toBeUndefined();
  });
  it("reports missing documents, measurements and photos honestly", () => {
    const ev = evidence({ sup: { carrier_estimate_text: " ", job_rec_id: "J-9001" }, measurements: [], photos: [] });
    expect(ev.missing.join(" ")).toMatch(/Carrier estimate/);
    expect(ev.missing.join(" ")).toMatch(/Roof measurements/);
    expect(ev.missing.join(" ")).toMatch(/Photos: none saved/);
    expect(selectedMeasurementText(ev, "all")).toBe("");
  });
  it("uses no lead evidence when the supplement has no single linked lead", () => {
    const ev = evidence({ lead: null, measurements: [], photos: [], sup: { carrier_estimate_text: "x", job_rec_id: null } });
    expect(ev.linkedLead).toBeNull();
    expect(ev.linkNote).toMatch(/not linked/);
  });
});

describe("what the same engine receives from Stormy", () => {
  const row = { address: "10 Sample Way", carrier: "Fixture Mutual", claim_number: "FX-1", loss_date: "2026-11-01", notes: "", carrier_estimate_text: "RFG 240 fixture line" };
  it("passes confirmed saved measurements and location, and no images", () => {
    const run = stormyRunInput(evidence(), { includeMeasurements: true });
    const content = macyRunContent(row, run.extra, run.photos) as { type: string; text?: string }[];
    expect(content).toHaveLength(1);
    expect(content.some((c) => c.type === "image")).toBe(false);
    expect(content[0]!.text).toContain("23.45 squares");
    expect(content[0]!.text).toContain("Fixture provider");
    expect(content[0]!.text).toContain("Testville");
    expect(content[0]!.text).toContain("0 photos follow");
    expect(content[0]!.text).not.toContain("front.jpg");
    expect(run.startEvent).toContain("no photos");
    expect(run.notIncluded.join(" ")).toMatch(/not examined/);
  });
  it("sends no measurements unless the person chose them", () => {
    const run = stormyRunInput(evidence(), { includeMeasurements: false });
    expect(run.extra.measurements).toBe("");
    expect(run.extra.priceSheet).toBe("");
    expect(run.included.join(" ")).not.toMatch(/Roof measurement/);
  });
  it("the editor's own inputs and photos still reach the engine unchanged", () => {
    const content = macyRunContent(row, { city: "A", county: "B", state: "C", workScope: "Reroof", priceSheet: "sheet", measurements: "30 SQ" }, [{ name: "a.jpg", dataUrl: "data:image/jpeg;base64,AA" }]) as { type: string }[];
    expect(content.map((c) => c.type)).toEqual(["text", "text", "image"]);
  });
});

describe("confirmation and routing", () => {
  it("the confirm card states what is and is not included and that nothing is sent", () => {
    const withM = supplementConfirmText("SUP-1", true); const without = supplementConfirmText("SUP-1", false);
    expect(withM).toMatch(/roof measurements saved on its linked lead/);
    expect(without).not.toMatch(/roof measurements saved/);
    for (const t of [withM, without]) { expect(t).toMatch(/Not included: photos/); expect(t).toMatch(/AI credits/); expect(t).toMatch(/Nothing is paid, submitted or emailed/); }
  });
  it("Stormy is the front door; old Macy and Maisie words still route there; analysis stays a confirmed job-edit write", () => {
    const s = STORMY_SKILLS.find((x) => x.id === "supplements")!;
    expect(s.label).toBe("Stormy Supplements");
    for (const q of ["Stormy, review this carrier estimate and prepare my supplement", "ask Maisie about the supplement", "send this to macy"]) expect(routeIntent(q)?.id).toBe("supplements");
    expect(WRITE_TOOLS.has("startMacyAnalysis")).toBe(true);
    expect(WRITE_TOOLS.has("handoffToMacy")).toBe(false);
    expect(s.toolPerm?.["startMacyAnalysis"]).toEqual({ area: "jobs", action: "edit" });
    expect(s.tools).not.toContain("submitSupplement");
  });
});
