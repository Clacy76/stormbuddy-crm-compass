import { describe, expect, it } from "vitest";
import { defaultSection, milestones, nextAction, type WorkspaceFacts } from "./job-workspace";

const none: WorkspaceFacts = { hasAppointment: false, hasHealthReport: false, hasMeasurements: false, hasProposal: false, docSent: false, docSigned: false, docProblem: false, claimFiled: false, job: null };

describe("job road map", () => {
  it("a brand-new lead's next action is scheduling the inspection", () => {
    expect(nextAction(milestones(none))?.label).toBe("Schedule inspection");
  });
  it("nothing is marked done without a record", () => {
    expect(milestones(none).every((m) => m.status !== "done")).toBe(true);
  });
  it("a proposal does not double as a draft estimate", () => {
    const steps = milestones({ ...none, hasAppointment: true, hasHealthReport: true, hasMeasurements: true, hasProposal: true });
    expect(steps.find((m) => m.id === "estimate")?.status).toBe("current");
    expect(steps.find((m) => m.id === "proposal")?.status).toBe("done");
  });
  it("an expired signing link blocks the contract step", () => {
    const f = { ...none, hasAppointment: true, hasHealthReport: true, hasMeasurements: true, hasEstimate: true, hasProposal: true, docSent: true, docProblem: true };
    const sig = milestones(f).find((m) => m.id === "signature");
    expect(sig?.status).toBe("blocked");
  });
  it("a sold job with no crew is blocked at crew scheduling", () => {
    const f = { ...none, hasAppointment: true, hasHealthReport: true, hasMeasurements: true, hasEstimate: true, hasProposal: true, docSigned: true, job: { stage: 1, crew: "Unassigned" } };
    expect(nextAction(milestones(f))?.label).toBe("Schedule crew");
    expect(milestones(f).find((m) => m.id === "crew")?.status).toBe("blocked");
  });
  it("insurance jobs add a claim step; retail jobs don't", () => {
    expect(milestones(none, "insurance").some((m) => m.id === "claim")).toBe(true);
    expect(milestones(none, "retail").some((m) => m.id === "claim")).toBe(false);
  });
  it("roles land on their own section", () => {
    expect(defaultSection("sales")).toBe("inspection");
    expect(defaultSection("pm")).toBe("production");
    expect(defaultSection("office")).toBe("documents");
    expect(defaultSection("owner")).toBe("overview");
  });
});
