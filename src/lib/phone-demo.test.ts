import { describe, it, expect } from "vitest";
import { SCENARIOS, runScenario } from "./phone-demo";
const s = (id: string) => SCENARIOS.find((x) => x.id === id)!;
const o = { inboundName: "Sarah", business: "Demo Roofing" };

describe("partner sandbox phone demo", () => {
  it("inbound uses the company's chosen name, outbound is always Jackie", () => {
    expect(runScenario(s("in-new-hail"), o).transcript[0]!.text).toContain("This is Sarah");
    expect(runScenario(s("out-approved"), o).agentName).toBe("Jackie");
  });
  it("new hail caller creates a lead", () => { expect(runScenario(s("in-new-hail"), o).outcome).toBe("lead_created"); });
  it("existing lead is matched, not duplicated", () => { const r = runScenario(s("in-existing"), { ...o, existingLeadFound: true }); expect(r.outcome).toBe("lead_matched"); expect(r.createsLead).toBe(false); });
  it("booking makes only an appointment request", () => { expect(runScenario(s("in-booking"), o).createsAppointment).toBe(true); });
  it("HarborShield enrollment alone is blocked", () => { const r = runScenario(s("out-noconsent"), o); expect(r.outcome).toBe("blocked_ineligible"); expect(r.eligibility.map((e) => e.reason)).toContain("no_ai_voice_consent"); });
  it("revoked/DNC number is blocked", () => { expect(runScenario(s("out-revoked"), o).eligibility.map((e) => e.reason)).toEqual(expect.arrayContaining(["consent_revoked", "on_dnc"])); });
  it("approved consented homeowner proceeds in simulation", () => { expect(runScenario(s("out-approved"), o).outcome).toBe("appointment_requested"); });
  it("opt-out suppresses and no answer creates nothing", () => { expect(runScenario(s("out-optout"), o).suppress).toBe(true); expect(runScenario(s("out-noanswer"), o).createsLead).toBe(false); });
  it("outside calling hours is blocked", () => { expect(runScenario(s("out-approved"), { ...o, now: new Date("2026-11-08T03:00:00Z") }).outcome).toBe("blocked_ineligible"); });
  it("every result is labeled simulated", () => { for (const x of SCENARIOS) expect(runScenario(x, o).simulated).toBe(true); });
});
