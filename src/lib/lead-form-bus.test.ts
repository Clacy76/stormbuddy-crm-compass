import { describe, expect, it } from "vitest";
import { onLeadForm, sendLeadForm, type LeadFormCommand } from "./lead-form-bus";

describe("voice lead form hand-off", () => {
  it("replays commands sent before the Leads page opened", () => {
    sendLeadForm({ action: "open" });
    sendLeadForm({ action: "fill", fields: { name: "Dante Williams" } });
    const got: LeadFormCommand[] = [];
    const off = onLeadForm((c) => got.push(c));
    expect(got.map((c) => c.action)).toEqual(["open", "fill"]);
    sendLeadForm({ action: "save" });
    expect(got[2]?.action).toBe("save");
    off();
  });
});
