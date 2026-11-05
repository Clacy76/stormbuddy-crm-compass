import { describe, expect, it } from "vitest";
import { conflicts, freeSlots, jobSummary, MISSING_METRICS, pipeline, report, summarizeJobs, trainingFor, validAppointment } from "./stormy-insights";
import { allowedTools, routeIntent, WRITE_TOOLS } from "./stormy-skills";
import { defaultScope, type Role } from "./permissions";

const TODAY = "2026-11-05";
const jobs = [
  { id: "J1", customer: "Grace", address: "1 Pine", stage: 3, crew: "Crew Bravo", value: 21300, start: "Oct 20" },
  { id: "J2", customer: "Oakmont HOA", address: "Bldg C", stage: 0, crew: "Unassigned", value: 204000, start: "TBD" },
  { id: "J3", customer: "Priya", address: "220 Elm", stage: 5, crew: "Crew Alpha", value: 18200, start: "Oct 02" },
];
const leads = [
  { id: "L1", name: "A", status: "New", rep: "Sam", created: "2026-10-30", source: "Canvassing", value: 10000 },
  { id: "L2", name: "B", status: "Contacted", rep: "Sam", created: "2026-11-04", source: "Referral", value: 5000 },
  { id: "L3", name: "C", status: "Proposal", rep: "Jo", created: "2026-11-01", source: "Canvassing", value: 8000 },
  { id: "L4", name: "D", status: "Won", rep: "Jo", created: "2026-09-01", source: "Referral", value: 12000 },
  { id: "L5", name: "E", status: "Lost", rep: "Sam", created: "2026-09-02", source: "Web" },
];
const events = [
  { id: "E1", title: "Inspection", date: "2026-11-06", time: "09:00", client: "Grace" },
  { id: "E2", title: "Meeting", date: "2026-11-06", time: "13:30", client: "Jo" },
  { id: "E3", title: "Old", date: "2026-10-01", time: "10:00" },
];
const proposals = [{ id: 1, created_at: "2026-11-02T10:00:00Z" }, { id: 2, created_at: "2026-10-02T10:00:00Z" }];
const data = { leads, jobs, events, proposals };

describe("job summaries", () => {
  it("reports status, milestones, crew and next step", () => {
    const j = jobSummary(jobs[0]!);
    expect(j.status).toBe("In Progress");
    expect(j.milestonesDone).toEqual(["Sold", "Materials", "Scheduled", "In Progress"]);
    expect(j.nextMilestone).toBe("Inspection");
    expect(j.crew).toBe("Crew Bravo");
    expect(j.blockers).toEqual([]);
  });
  it("flags missing crew and start date as blockers", () => {
    const j = jobSummary(jobs[1]!);
    expect(j.blockers).toEqual(expect.arrayContaining(["No crew assigned", "No start date set"]));
    expect(j.nextAction).toBe("Assign a crew");
  });
  it("filters to blocked jobs and counts by status", () => {
    const r = summarizeJobs(jobs, { onlyBlocked: true });
    expect(r.matched).toBe(1);
    expect(r.byStatus["Invoiced"]).toBe(1);
  });
});

describe("pipeline Q&A", () => {
  it("counts leads by stage and open value", () => {
    const p = pipeline(data, TODAY);
    expect(p.byStage).toMatchObject({ New: 1, Contacted: 1, Proposal: 1, Won: 1, Lost: 1 });
    expect(p.openPipelineValue).toBe(23000);
    expect(p.savedProposals).toBe(2);
    expect(p.soldJobs).toBe(3);
  });
  it("follow-ups due are New/Contacted leads 3+ days old", () => {
    expect(pipeline(data, TODAY).followUpsDue.map((l) => l.id)).toEqual(["L1"]);
  });
  it("filters by rep and stage", () => {
    const p = pipeline(data, TODAY, { rep: "Jo", status: "Proposal" });
    expect(p.totalLeads).toBe(2);
    expect(p.leadsInRequestedStage.map((l) => l.id)).toEqual(["L3"]);
  });
  it("upcoming appointments exclude past ones", () => {
    expect(pipeline(data, TODAY).upcomingAppointments.map((e) => e.id)).toEqual(["E1", "E2"]);
  });
});

describe("reporting", () => {
  it("uses real counts and discloses missing metrics", () => {
    const r = report(data, "2026-11");
    expect(r.newLeadsThisMonth).toBe(2);
    expect(r.winRateOfDecidedLeads).toBe(50);
    expect(r.activeJobs).toBe(2);
    expect(r.invoicedJobValue).toBe(18200);
    expect(r.proposalsSavedThisMonth).toBe(1);
    expect(r.notAvailable).toEqual(MISSING_METRICS);
  });
  it("win rate is null, not zero, with no decided leads", () => {
    expect(report({ ...data, leads: [leads[0]!] }, "2026-11").winRateOfDecidedLeads).toBeNull();
  });
});

describe("scheduling", () => {
  it("finds overlapping appointments", () => {
    expect(conflicts(events, "2026-11-06", "09:30").map((e) => e.id)).toEqual(["E1"]);
    expect(conflicts(events, "2026-11-06", "10:00")).toEqual([]);
    expect(conflicts(events, "2026-11-06", "09:30", 60, "E1")).toEqual([]);
  });
  it("suggests open times around bookings", () => {
    const s = freeSlots(events, "2026-11-06");
    expect(s).not.toContain("09:00");
    expect(s).not.toContain("08:30");
    expect(s).toContain("10:00");
    expect(s).not.toContain("13:00");
    expect(s[0]).toBe("08:00");
  });
  it("rejects bad appointment input", () => {
    expect(validAppointment({ title: "", date: "tomorrow", time: "9am" })).toHaveLength(3);
    expect(validAppointment({ title: "Insp", date: "2026-11-06", time: "09:00" })).toEqual([]);
  });
  it("booking, moving, adding leads and jobs require confirmation", () => {
    for (const t of ["addAppointment", "rescheduleAppointment", "addLead", "addJob"]) expect(WRITE_TOOLS.has(t)).toBe(true);
    for (const t of ["calendarAvailability", "pipelineQuestion", "jobSummaries", "businessReport"]) expect(WRITE_TOOLS.has(t)).toBe(false);
  });
});

describe("training guidance", () => {
  it("gives role-appropriate manuals and never claims progress", () => {
    expect(trainingFor("sales").lessons[0]!.title).toBe("Sales Rep Manual");
    expect(trainingFor("owner").lessons.map((l) => l.title)).toContain("Owner Manual");
    expect(trainingFor("sales").progress).toMatch(/isn't synced/);
  });
});

const canFor = (role: Role) => (a: Parameters<typeof defaultScope>[1], x: Parameters<typeof defaultScope>[2]) => defaultScope(role, a, x) !== "none";
describe("authorization for new skills", () => {
  it("crew can read jobs but not pipeline or reports", () => {
    const t = allowedTools(canFor("crew"));
    expect(t.has("jobSummaries")).toBe(true);
    expect(t.has("pipelineQuestion")).toBe(false);
    expect(t.has("businessReport")).toBe(false);
  });
  it("sales reps can book but office-only edits follow role", () => {
    const sales = allowedTools(canFor("sales"));
    expect(sales.has("calendarAvailability")).toBe(true);
    expect(sales.has("addAppointment")).toBe(true);
    expect(sales.has("rescheduleAppointment")).toBe(true);
    const crew = allowedTools(canFor("crew"));
    expect(crew.has("addAppointment")).toBe(false);
    expect(crew.has("rescheduleAppointment")).toBe(false);
  });
  it("company admins (users/settings only) get no CRM data tools", () => {
    const t = allowedTools(canFor("admin"));
    for (const n of ["jobSummaries", "pipelineQuestion", "businessReport", "calendarAvailability"]) expect(t.has(n)).toBe(false);
    expect(t.has("trainingPaths")).toBe(true);
  });
  it("routes the new quick prompts", () => {
    expect(routeIntent("Which jobs are blocked?")?.id).toBe("jobs");
    expect(routeIntent("When am I free tomorrow?")).not.toBeNull();
    expect(routeIntent("reschedule the Grace inspection")?.id).toBe("appointments");
    expect(routeIntent("What training should I start with?")?.id).toBe("training");
  });
});
