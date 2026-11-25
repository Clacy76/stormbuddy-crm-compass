import { describe, expect, it } from "vitest";
import { appointmentsForLead, createAppointment, localDateInputValue, withAppointmentLead } from "./appointments";
import type { Lead } from "./demo-data";

const lead = (id: string, name = "QA Same Name", address = `${id} Test Ave, Testville TX 75000`): Lead => ({
  id,
  name,
  address,
  source: "Isolated QA",
  status: "Inspection",
  value: 0,
  rep: `Rep ${id}`,
  created: "2026-11-25",
  phone: `555-${id}`,
  email: `${id.toLowerCase()}@example.test`,
});

describe("lead-linked appointments", () => {
  it("creates a direct inspection with the stable lead ID and all contact/property fields", () => {
    const event = createAppointment({ id: "QA-E-1", lead: lead("QA-L-1"), date: "2026-11-26", timeZone: "America/Chicago" });
    expect(event).toMatchObject({
      leadId: "QA-L-1",
      client: "QA Same Name",
      address: "QA-L-1 Test Ave, Testville TX 75000",
      phone: "555-QA-L-1",
      email: "qa-l-1@example.test",
      assignee: "Rep QA-L-1",
      category: "Inspection",
      title: "Roof inspection",
      timeZone: "America/Chicago",
    });
  });

  it("starts the global picker unlinked instead of guessing a client", () => {
    const event = createAppointment({ id: "QA-E-2", date: "2026-11-26" });
    expect(event.leadId).toBeUndefined();
    expect(event.client).toBe("");
    expect(event.category).toBe("Inspection");
  });

  it("rapid lead switching resets every stale value, including missing contact fields", () => {
    const first = withAppointmentLead(createAppointment({ id: "QA-E-3", date: "2026-11-26" }), lead("QA-L-1"));
    const secondLead = lead("QA-L-2");
    delete secondLead.phone;
    delete secondLead.email;
    const second = withAppointmentLead(first, secondLead);
    expect(second).toMatchObject({ leadId: "QA-L-2", address: "QA-L-2 Test Ave, Testville TX 75000", assignee: "Rep QA-L-2" });
    expect(second.phone).toBeUndefined();
    expect(second.email).toBeUndefined();
    expect(first.leadId).toBe("QA-L-1");
  });

  it("uses IDs to distinguish two authorized clients with the same name", () => {
    const one = lead("QA-L-1");
    const two = lead("QA-L-2");
    const event = withAppointmentLead(createAppointment({ id: "QA-E-4", date: "2026-11-26" }), two);
    expect(appointmentsForLead([event], one, [one, two])).toEqual([]);
    expect(appointmentsForLead([event], two, [one, two])).toEqual([event]);
  });

  it("keeps an unambiguous legacy name-only appointment visible without writing a new association", () => {
    const one = lead("QA-L-1", "Unique QA");
    const legacy = { ...createAppointment({ id: "QA-E-5", date: "2026-11-26" }), client: "Unique QA" };
    expect(appointmentsForLead([legacy], one, [one])).toEqual([legacy]);
    expect(legacy.leadId).toBeUndefined();
  });

  it("does not attach a legacy name-only appointment when two leads share that name", () => {
    const one = lead("QA-L-1");
    const two = lead("QA-L-2");
    const legacy = { ...createAppointment({ id: "QA-E-6", date: "2026-11-26" }), client: one.name };
    expect(appointmentsForLead([legacy], one, [one, two])).toEqual([]);
    expect(appointmentsForLead([legacy], two, [one, two])).toEqual([]);
  });

  it("uses local calendar fields rather than UTC date conversion", () => {
    expect(localDateInputValue(new Date(2026, 10, 25, 23, 30))).toBe("2026-11-25");
  });
});
