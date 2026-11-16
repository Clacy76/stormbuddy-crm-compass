import { describe, expect, it } from "vitest";
import { acknowledgementProgress, dateForTimeZone, parsePlanList, plansForToday, validateDailyPlan, type DailyPlan, type DailyPlanInput } from "./daily-plan";

const valid: DailyPlanInput = {
  title: "Morning canvass", plan_date: "2026-11-16", start_time: "08:00", end_time: "12:00", timezone: "America/Chicago",
  meeting_location: "Office", target_area: "Main Street", target_lat: 33.1, target_lng: -96.7,
  instructions: "Check in before knocking.", checklist: ["Safety check"], materials: ["Clipboards"], audience_type: "members", team_id: null,
  member_ids: ["00000000-0000-0000-0000-000000000001"],
};
const plan = (patch: Partial<DailyPlan>): DailyPlan => ({ ...valid, id: "p1", company_id: "c1", status: "published", created_by: "u1", updated_by: "u1", created_at: "", updated_at: "", ...patch });

describe("daily plan rules", () => {
  it("accepts a complete selected-member plan", () => expect(validateDailyPlan(valid)).toEqual([]));
  it("requires end after start on the same local plan date", () => expect(validateDailyPlan({ ...valid, end_time: "07:59" })).toContain("End time must be after start time on the plan date."));
  it("rejects invalid timezones instead of assuming UTC", () => expect(validateDailyPlan({ ...valid, timezone: "Mars/Olympus" })).toContain("Enter a valid IANA timezone, such as America/Chicago."));
  it("rejects impossible calendar dates", () => expect(validateDailyPlan({ ...valid, plan_date: "2026-02-31" })).toContain("Enter a valid plan date."));
  it("requires selected recipients", () => expect(validateDailyPlan({ ...valid, member_ids: [] })).toContain("Select at least one teammate."));
  it("requires a team for team assignment", () => expect(validateDailyPlan({ ...valid, audience_type: "team" })).toContain("Choose a team."));
  it("rejects partial or nonfinite map coordinates", () => {
    expect(validateDailyPlan({ ...valid, target_lat: null })).toContain("Target coordinates must come from a valid address suggestion.");
    expect(validateDailyPlan({ ...valid, target_lat: Number.NaN })).toContain("Target coordinates must come from a valid address suggestion.");
  });
  it("requires instructions and a target area", () => {
    expect(validateDailyPlan({ ...valid, instructions: " " })).toContain("Enter work instructions.");
    expect(validateDailyPlan({ ...valid, target_area: " " })).toContain("Enter a target knocking area or address.");
  });
  it("enforces list limits", () => expect(validateDailyPlan({ ...valid, checklist: Array.from({ length: 41 }, (_, i) => String(i)) })).toContain("Keep each list to 40 items of 300 characters or fewer."));
  it("uses each plan's timezone for today across a UTC boundary", () => {
    const now = new Date("2026-11-17T02:00:00Z");
    expect(dateForTimeZone(now, "America/Chicago")).toBe("2026-11-16");
    expect(plansForToday([plan({})], now)).toHaveLength(1);
    expect(plansForToday([plan({ timezone: "UTC" })], now)).toHaveLength(0);
  });
  it("never shows drafts in today's staff assignments", () => expect(plansForToday([plan({ status: "draft" })], new Date("2026-11-16T15:00:00Z"))).toHaveLength(0));
  it("trims one-per-line checklist and material entries", () => expect(parsePlanList(" Safety \n\n Clipboards \n")).toEqual(["Safety", "Clipboards"]));
  it("counts acknowledgements only from current recipients", () => expect(acknowledgementProgress("p1", [{ plan_id: "p1", user_id: "u1" }, { plan_id: "p1", user_id: "u2" }], [{ plan_id: "p1", user_id: "u1", acknowledged_at: "now" }, { plan_id: "p1", user_id: "removed", acknowledged_at: "now" }])).toEqual({ assigned: 2, acknowledged: 1 }));
});
