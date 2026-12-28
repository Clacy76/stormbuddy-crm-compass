import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyAction, canOpen, demoOffice, illustrativeShareCents, isPartnerPreviewHost, sharedWork, viewsFor, visibleWork, type OfficeAction, type OfficeState, type Persona } from "./partner-office";

const NOW = 1_800_000_000_000;
const manager: Persona = { kind: "manager" };
const writerA: Persona = { kind: "writer", id: "w1" };
const lonePine: Persona = { kind: "contractor", id: "lone-pine" };
const bluebird: Persona = { kind: "contractor", id: "bluebird" };
const job = (s: OfficeState, id: string) => s.work.find((w) => w.id === id)!;
const run = (s: OfficeState, p: Persona, a: OfficeAction) => applyAction(s, p, a, NOW);

describe("partner office role boundary", () => {
  it("opens a job for the office only when the contractor shared that exact job", () => {
    const s = demoOffice(NOW);
    expect(canOpen(s, manager, job(s, "PO-1001"))).toBe(true);
    expect(canOpen(s, manager, job(s, "PO-1004"))).toBe(false);
    const shared = run(s, bluebird, { type: "consent", id: "PO-1004", value: "granted" }).state;
    expect(canOpen(shared, manager, job(shared, "PO-1004"))).toBe(true);
    expect(run(s, manager, { type: "consent", id: "PO-1004", value: "granted" }).error).toBeTruthy();
  });

  it("closes access when the contractor stops sharing or is deactivated", () => {
    const s = demoOffice(NOW);
    const withdrawn = run(s, lonePine, { type: "consent", id: "PO-1001", value: "withdrawn" }).state;
    expect(canOpen(withdrawn, manager, job(withdrawn, "PO-1001"))).toBe(false);
    expect(visibleWork(withdrawn, writerA)).toEqual([]);
    const off = run(s, manager, { type: "contractorState", id: "lone-pine", value: "deactivated" }).state;
    expect(canOpen(off, manager, job(off, "PO-1001"))).toBe(false);
  });

  it("limits writers to assigned work and contractors to their own", () => {
    const s = demoOffice(NOW);
    expect(visibleWork(s, writerA).map((w) => w.id)).toEqual(["PO-1001"]);
    expect(visibleWork(s, bluebird).map((w) => w.id)).toEqual(["PO-1002", "PO-1004"]);
    expect(viewsFor(writerA)).not.toContain("referrals");
    expect(viewsFor(lonePine)).not.toContain("contractors");
    expect(run(s, writerA, { type: "assign", id: "PO-1001", writerId: "w2" }).error).toBeTruthy();
    expect(run(s, bluebird, { type: "note", id: "PO-1001", text: "x" }).error).toBeTruthy();
  });

  it("needs a contractor-approved quote before delivery, and lets the contractor ask for a revision", () => {
    let s = run(demoOffice(NOW), manager, { type: "accept", id: "PO-1003" }).state;
    s = run(s, manager, { type: "assign", id: "PO-1003", writerId: "w3" }).state;
    s = run(s, manager, { type: "quote", id: "PO-1003", cents: 40000 }).state;
    expect(run(s, manager, { type: "deliver", id: "PO-1003" }).error).toContain("approve the quote");
    expect(run(s, manager, { type: "approveQuote", id: "PO-1003" }).error).toBeTruthy();
    s = run(s, lonePine, { type: "approveQuote", id: "PO-1003" }).state;
    s = run(s, manager, { type: "deliver", id: "PO-1003" }).state;
    expect(job(s, "PO-1003").status).toBe("delivered");
    s = run(s, lonePine, { type: "revise", id: "PO-1003" }).state;
    expect(job(s, "PO-1003")).toMatchObject({ status: "accepted", revisions: 1 });
  });

  it("contractor drill-down and documents exclude unshared and unrelated jobs", () => {
    const s = demoOffice(NOW);
    expect(sharedWork(s, manager, "bluebird").map((w) => w.id)).toEqual(["PO-1002"]);
    expect(sharedWork(s, writerA, "bluebird")).toEqual([]);
    expect(sharedWork(s, bluebird, "lone-pine")).toEqual([]);
    const off = run(s, manager, { type: "contractorState", id: "bluebird", value: "deactivated" }).state;
    expect(sharedWork(off, manager, "bluebird")).toEqual([]);
  });

  it("sends work back and records who did it", () => {
    const s = run(demoOffice(NOW), writerA, { type: "needInfo", id: "PO-1001", item: "Valley photo" }).state;
    expect(job(s, "PO-1001")).toMatchObject({ status: "needs_info", missing: ["Valley photo"] });
    expect(job(s, "PO-1001").audit.at(-1)).toMatchObject({ who: "Writer A (Demo)", event: "Sent back for: Valley photo" });
  });

  it("illustrates 20% and 25% of collected active subscriptions only", () => {
    const { referrals } = demoOffice(NOW);
    expect(illustrativeShareCents(referrals, "referral")).toBe(8000);
    expect(illustrativeShareCents(referrals, "distribution")).toBe(10000);
    expect(illustrativeShareCents([{ id: "x", company: "x", status: "Subscription ended", collectedCents: 50000 }], "referral")).toBe(0);
  });
});

describe("partner office isolation", () => {
  it("stays off the published site", () => {
    for (const h of ["newlook.stormbuddy.co", "stormbuddy-crm-compass.lovable.app", "preview--x.example.com"]) expect(isPartnerPreviewHost(h)).toBe(false);
    for (const h of ["localhost", "id-preview-2--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app", "57bab958-80ba-4682-a74a-cdec72e772d6.lovableproject.com"]) expect(isPartnerPreviewHost(h)).toBe(true);
  });

  it("has no database, server function, network or browser-storage call in its files", () => {
    for (const f of ["src/lib/partner-office.ts", "src/components/app/PartnerOffice.tsx", "src/components/app/PartnerOfficeShell.tsx", "src/routes/_authenticated/partner-office.tsx"]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/integrations\/supabase|useServerFn|createServerFn|fetch\(|localStorage|useCrm|useCompany/);
    }
  });
});
