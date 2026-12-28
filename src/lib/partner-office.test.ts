import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyAction, canOpen, demoOffice, illustrativeShareCents, isPartnerPreviewHost, letterDraft, serviceInvoiceLedger, sharedWork, viewsFor, visibleWork, type OfficeAction, type OfficeState, type Persona } from "./partner-office";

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

describe("partner service invoice", () => {
  const today = "2026-12-28";
  const save = (id: string, lines: { description: string; qty: number; unitCents: number }[]): OfficeAction => ({ type: "saveInvoice", id, lines, terms: "net15", today });

  it("bills exactly the quote the contractor approved, in whole cents", () => {
    const s = demoOffice(NOW);
    expect(run(s, manager, save("PO-1001", [{ description: "Service", qty: 1, unitCents: 15001 }])).error).toContain("approved quote of $150.00");
    expect(run(s, manager, save("PO-1001", [{ description: "Service", qty: 0, unitCents: 15000 }])).error).toBeTruthy();
    expect(run(s, manager, save("PO-1003", [{ description: "Service", qty: 1, unitCents: 40000 }])).error).toContain("approve the service quote");
    const saved = run(s, manager, save("PO-1001", [{ description: "Review", qty: 1.5, unitCents: 8000 }, { description: "Report", qty: 3, unitCents: 1000 }])).state;
    expect(job(saved, "PO-1001").invoice).toMatchObject({ number: "DEMO-INV-1001", due: "2027-01-12", paidOn: null });
    expect(serviceInvoiceLedger(job(saved, "PO-1001"), "Lone Pine")).toMatchObject({ billed: 150, paid: 0, jobId: "PO-1001" });
  });

  it("stops matching when the quote changes, and only simulates payment", () => {
    const s = run(demoOffice(NOW), manager, save("PO-1001", [{ description: "Service", qty: 1, unitCents: 15000 }])).state;
    const paid = run(s, manager, { type: "markPaid", id: "PO-1001", on: today }).state;
    expect(serviceInvoiceLedger(job(paid, "PO-1001"), "Lone Pine")?.paid).toBe(150);
    expect(job(paid, "PO-1001").audit.at(-1)?.event).toContain("no money moved");
    const requoted = run(s, manager, { type: "quote", id: "PO-1001", cents: 20000 }).state;
    expect(serviceInvoiceLedger(job(requoted, "PO-1001"), "Lone Pine")).toBeNull();
  });

  it("is office-manager only and closes with job sharing", () => {
    const s = demoOffice(NOW), a = save("PO-1001", [{ description: "Service", qty: 1, unitCents: 15000 }]);
    expect(run(s, writerA, a).error).toBeTruthy();
    expect(run(s, lonePine, a).error).toBeTruthy();
    expect(viewsFor(writerA)).not.toContain("invoices");
    const off = run(s, lonePine, { type: "consent", id: "PO-1001", value: "withdrawn" }).state;
    expect(run(off, manager, a).error).toContain("isn't shared");
  });
});

describe("partner correspondence", () => {
  const permission = { document: "demo-authorization.pdf", signedOn: "2026-12-20", professional: "Demo Licensed Adjuster", license: "Demo license 000, TX" };
  const insurer = { company: "Sample Mutual (fictional)", contact: "Demo Desk", email: "desk@insurer.example.com" };

  it("always addresses a contractor letter to that job's contractor", () => {
    const s = run(demoOffice(NOW), manager, { type: "letter", id: "PO-1002", kind: "request", insurer, subject: "Files", body: "Please add them." }).state;
    expect(job(s, "PO-1002").letters[0]?.to.email).toBe("office@bluebird.example.com");
    const w = job(s, "PO-1002");
    expect(letterDraft("request", w, s.contractors[1]!, "Office").body).toContain("Shingle color and product choice");
    expect(run(s, manager, { type: "letter", id: "PO-1004", kind: "general", subject: "x", body: "x" }).error).toContain("isn't shared");
  });

  it("keeps insurer drafts locked until the contractor records complete permission", () => {
    const s = demoOffice(NOW), letter: OfficeAction = { type: "letter", id: "PO-1001", kind: "insurer", insurer, subject: "Documents", body: "Attached." };
    expect(run(s, manager, letter).error).toContain("signed authorization");
    expect(run(s, manager, { type: "insurerPermission", id: "PO-1001", value: permission }).error).toBeTruthy();
    expect(run(s, lonePine, { type: "insurerPermission", id: "PO-1001", value: { ...permission, license: " " } }).error).toBeTruthy();
    const ok = run(s, lonePine, { type: "insurerPermission", id: "PO-1001", value: permission }).state;
    expect(job(run(ok, manager, letter).state, "PO-1001").letters).toHaveLength(1);
    expect(run(ok, manager, { ...letter, insurer: { company: "", contact: "", email: "" } }).error).toBeTruthy();
    const withdrawn = run(ok, lonePine, { type: "insurerPermission", id: "PO-1001", value: null }).state;
    expect(run(withdrawn, manager, letter).error).toBeTruthy();
  });
});

describe("partner office isolation", () => {
  it("stays off the published site", () => {
    for (const h of ["newlook.stormbuddy.co", "stormbuddy-crm-compass.lovable.app", "preview--x.example.com"]) expect(isPartnerPreviewHost(h)).toBe(false);
    for (const h of ["localhost", "id-preview-2--57bab958-80ba-4682-a74a-cdec72e772d6.lovable.app", "57bab958-80ba-4682-a74a-cdec72e772d6.lovableproject.com"]) expect(isPartnerPreviewHost(h)).toBe(true);
  });

  it("has no database, server function, network or browser-storage call in its files", () => {
    for (const f of ["src/lib/partner-office.ts", "src/components/app/PartnerOffice.tsx", "src/components/app/PartnerOfficeBilling.tsx", "src/components/app/PartnerOfficeShell.tsx", "src/routes/_authenticated/partner-office.tsx"]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/integrations\/supabase|useServerFn|createServerFn|fetch\(|localStorage|useCrm|useCompany/);
    }
  });
});
