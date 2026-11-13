import { describe, expect, it } from "vitest";
import { handoffInputSchema, reviewBlocker, scheduleChanged } from "./production-handoff";

const input = {
  companyId: "5e1f53c1-c858-4b6d-b537-eb08ac35ee0a", jobId: "J-100", leadId: "L-100",
  requestId: "cb9a79c1-1f34-4de2-aec1-5806531c07d2", installDate: "2026-11-20", startWindow: "8:00–10:00 AM",
  timezone: "America/Chicago", customerAgreed: true as const, notes: "Customer prefers morning.",
  context: { documents: [{ title: "Signed contract", status: "signed" }], checklist: [{ label: "Signed contract", status: "done" }] },
};

describe("production handoff rules", () => {
  it("requires explicit customer agreement", () => {
    expect(handoffInputSchema.safeParse({ ...input, customerAgreed: false }).success).toBe(false);
  });
  it("rejects an invalid timezone", () => {
    expect(handoffInputSchema.safeParse({ ...input, timezone: "Mars/Roof" }).success).toBe(false);
  });
  it("preserves the agreed time window and job context", () => {
    const parsed = handoffInputSchema.parse(input);
    expect(parsed.startWindow).toBe("8:00–10:00 AM");
    expect(parsed.context.documents[0]?.status).toBe("signed");
  });
  it("detects a changed date, window or timezone", () => {
    const original = { install_date: "2026-11-20", start_window: "8:00 AM", timezone: "America/Chicago" };
    expect(scheduleChanged(original, { installDate: "2026-11-21", startWindow: "8:00 AM", timezone: "America/Chicago" })).toBe(true);
    expect(scheduleChanged(original, { installDate: "2026-11-20", startWindow: "8:00 AM", timezone: "America/Chicago" })).toBe(false);
  });
  it("requires customer reconfirmation only when the manager changes the schedule", () => {
    expect(reviewBlocker(true, false)).toMatch(/reconfirmation/);
    expect(reviewBlocker(true, true)).toBeNull();
    expect(reviewBlocker(false, false)).toBeNull();
  });
});
